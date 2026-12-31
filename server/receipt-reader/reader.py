"""Reads the receipts that shops photograph.

Asks the database for the next photo, finds the customer and the total on it, has the model on this machine
read those, and brings the text back. It only makes outgoing requests, and keeps nothing: a photo lives in memory while it is read.
"""

import base64
import io
import json
import os
import re
import sys
import time
import urllib.request

from PIL import Image, ImageOps

import finder

API = os.environ['SUPABASE_URL'].rstrip('/') + '/rest/v1/rpc/'
ANON = os.environ['SUPABASE_ANON_KEY']
KEY = os.environ['READER_KEY']
MODEL = os.environ.get('MODEL_URL', 'http://model:8080') + '/v1/chat/completions'
# The most the model sees. More is slower: a whole photo of 0.8 megapixels took 69 seconds on the server.
PIXELS = int(os.environ.get('PIXELS', 768 * 1024))
# How long the model has. The shop waits meanwhile, and so does the next receipt.
SECONDS = int(os.environ.get('MODEL_SECONDS', 90))
LINE = 64  # The same for one line of text, when the parts to read were found.
UNCLEAR = 'UNCLEAR'  # Said instead of the text for a photo nobody could read (the apps ask for another).
PROMPT = 'Convert this document to Markdown: headings, paragraphs, lists and tables in reading order. Include only the diacritics visible in the image.'

Image.MAX_IMAGE_PIXELS = 60_000_000


def post(url, body, headers=None, timeout=20):
    req = urllib.request.Request(url, json.dumps(body).encode(), {'content-type': 'application/json', **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        raw = res.read()
    return json.loads(raw) if raw else None


def rpc(name, **args):
    return post(API + name, {'p_key': KEY, **args}, {'apikey': ANON})


def together(parts):
    """One picture of the parts, one under the other."""
    if len(parts) == 1:
        return parts[0]
    im = Image.new('RGB', (parts[0].width, sum(p.height for p in parts)))
    top = 0
    for p in parts:
        im.paste(p, (0, top))
        top += p.height
    return im


def prepare(photo, first=None):
    """Upright (phones note the turn beside the picture), the parts to read, as large as the model reads well,
    and the money lines that the model isn't shown, to go after its text. Last, the whole text when the
    receipt is read without the model: then there is no picture. And the customer's lines as PaddleOCR
    can read them from their places, for when the model doesn't answer.
    `first` is given what PaddleOCR alone makes of the receipt, ahead of the rest."""
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(photo), formats=['JPEG', 'PNG', 'WEBP'])).convert('RGB')
    looked, paid = None, []
    if first:
        try:
            looked = finder.look(im)
            if finder.unreadable(looked):  # Said at once: the model would take a minute to find nothing.
                return None, [], False, UNCLEAR, None
            words, paid = finder.first_words(looked)
            first(words)
        except Exception as e:  # The model's reading does without it.
            print('no first reading:', type(e).__name__, getattr(e, 'code', ''), flush=True)

    def places(photo=im):
        return finder.by_place(photo, looked) if looked else None

    if paid:  # The money is certain: only the customer is left, and PaddleOCR reads their lines.
        try:
            lines = places()
            if lines:
                return None, paid, True, '\n'.join([*lines, *paid]), None
        except Exception as e:
            print('not read from its places:', type(e).__name__, flush=True)
    try:
        found = finder.find(im, looked, bool(paid))
    except Exception as e:  # The whole photo is slower, and still right.
        print('the finder failed:', type(e).__name__, flush=True)
        found = None
    scale = 1.0  # Never larger than it is: enlarged letters are slower to read, and read worse.
    if found:
        boxes, line = found
        im = together([im.crop(box) for box in boxes])
        scale = min(scale, LINE / line)
    elif looked:  # The customer wasn't found: at least look closely at the paper, not at what is around it.
        try:
            box = finder.written(im, looked)
            if box:
                im = im.crop(box)
        except Exception as e:
            print('the paper was not cut out:', type(e).__name__, flush=True)
    scale = min(scale, (PIXELS / (im.width * im.height)) ** 0.5)
    im = im.resize((max(32, round(im.width * scale)), max(32, round(im.height * scale))), Image.LANCZOS)
    out = io.BytesIO()
    im.save(out, 'JPEG', quality=95)
    return out.getvalue(), paid if found else [], bool(found), None, places  # The whole photo has its own totals.


def read(photo, first=None):
    picture, paid, cut, placed, places = prepare(photo, first)
    if placed is not None:
        print('too blurred to read' if placed == UNCLEAR else 'read without the model', flush=True)
        return placed
    print('read by the model', flush=True)
    url = 'data:image/jpeg;base64,' + base64.b64encode(picture).decode()
    try:
        answer = post(MODEL, {
            'messages': [{'role': 'user', 'content': [{'type': 'image_url', 'image_url': {'url': url}}, {'type': 'text', 'text': PROMPT}]}],
            'temperature': 0,
            # A model that repeats itself is stopped, and what it read first is kept. The customer's lines are
            # short; a whole photo has the items too.
            'max_tokens': 400 if cut else 800,
        }, timeout=SECONDS)
        text = re.sub(r'<think>.*?</think>', '', answer['choices'][0]['message']['content'], flags=re.S).strip()
    except Exception as e:
        # Something rather than nothing: the customer's lines as PaddleOCR reads them, if it finds them.
        lines = places()
        if not lines:
            raise
        print('the model did not answer, read from the places:', type(e).__name__, flush=True)
        return '\n'.join([*lines, *paid])
    return '\n'.join([text, *paid])


def once():
    """Reads one receipt. False when none is waiting."""
    rows = rpc('take_receipt')
    if not rows:
        return False
    started = time.monotonic()
    words = None
    def first(found):
        rpc('note_receipt', p_id=rows[0]['id'], p_words=found)
        print(f'first reading in {time.monotonic() - started:.0f}s', flush=True)

    try:
        words = read(base64.b64decode(rows[0]['photo']), first)
    except Exception as e:  # A bad photo must not stop the next one.
        print('failed:', type(e).__name__, flush=True)
    rpc('finish_receipt', p_id=rows[0]['id'], p_words=words)
    # Never the text: it holds a customer's name and address.
    print(f'{"read" if words is not None else "gave up"} in {time.monotonic() - started:.0f}s', flush=True)
    return True


def try_one():
    """Reads the photo on stdin and prints it: to see that the model works here, and how fast."""
    photo = sys.stdin.buffer.read()
    started = time.monotonic()
    print(read(photo, lambda found: print(f'{found}\n--- first reading, {time.monotonic() - started:.0f} seconds')))
    print(f'--- {time.monotonic() - started:.0f} seconds')


def pause(idle_for):
    """Seconds before asking again: often while shops are sending receipts, less often after ten quiet minutes."""
    return 3 if idle_for < 600 else 8


def main():
    wait = 3
    read_at = time.monotonic()
    while True:
        try:
            if once():
                wait = 3
                read_at = time.monotonic()
                continue
            wait = pause(time.monotonic() - read_at)
        except Exception as e:
            # The network, or the database during an update. The key isn't in the message.
            print('the database did not answer, or does not know this key:', type(e).__name__, getattr(e, 'code', ''), flush=True)
            wait = min(wait * 2, 60)
        time.sleep(wait)


if __name__ == '__main__':
    try_one() if '--try' in sys.argv else main()
