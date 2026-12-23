"""Reads the receipts that shops photograph.

Asks the database for the next photo, has the model on this machine read it, and brings the text
back. It only makes outgoing requests, and keeps nothing: a photo lives in memory while it is read.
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

API = os.environ['SUPABASE_URL'].rstrip('/') + '/rest/v1/rpc/'
ANON = os.environ['SUPABASE_ANON_KEY']
KEY = os.environ['READER_KEY']
MODEL = os.environ.get('MODEL_URL', 'http://model:8080') + '/v1/chat/completions'
# What the model sees. More is slower: 0.8 megapixels takes about 25 seconds on two cores.
PIXELS = int(os.environ.get('PIXELS', 768 * 1024))
PROMPT = 'Convert this document to Markdown: headings, paragraphs, lists and tables in reading order. Include only the diacritics visible in the image.'

Image.MAX_IMAGE_PIXELS = 60_000_000


def post(url, body, headers=None, timeout=20):
    req = urllib.request.Request(url, json.dumps(body).encode(), {'content-type': 'application/json', **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        raw = res.read()
    return json.loads(raw) if raw else None


def rpc(name, **args):
    return post(API + name, {'p_key': KEY, **args}, {'apikey': ANON})


def prepare(photo):
    """Upright (phones note the turn beside the picture) and of the size the model reads well."""
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(photo), formats=['JPEG', 'PNG', 'WEBP'])).convert('RGB')
    k = (PIXELS / (im.width * im.height)) ** 0.5
    im = im.resize((max(32, round(im.width * k)), max(32, round(im.height * k))), Image.LANCZOS)
    out = io.BytesIO()
    im.save(out, 'JPEG', quality=95)
    return out.getvalue()


def read(photo):
    url = 'data:image/jpeg;base64,' + base64.b64encode(prepare(photo)).decode()
    # Shorter than the 3 minutes after which the database gives the photo out again.
    answer = post(MODEL, {
        'messages': [{'role': 'user', 'content': [{'type': 'image_url', 'image_url': {'url': url}}, {'type': 'text', 'text': PROMPT}]}],
        'temperature': 0,
        'max_tokens': 800,
    }, timeout=160)
    return re.sub(r'<think>.*?</think>', '', answer['choices'][0]['message']['content'], flags=re.S).strip()


def once():
    """Reads one receipt. False when none is waiting."""
    rows = rpc('take_receipt')
    if not rows:
        return False
    started = time.monotonic()
    words = None
    try:
        words = read(base64.b64decode(rows[0]['photo']))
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
    print(read(photo))
    print(f'--- {time.monotonic() - started:.0f} seconds')


def main():
    wait = 3
    while True:
        try:
            if once():
                wait = 3
                continue
            wait = 3
        except Exception as e:
            # The network, or the database during an update. The key isn't in the message.
            print('the database did not answer, or does not know this key:', type(e).__name__, getattr(e, 'code', ''), flush=True)
            wait = min(wait * 2, 60)
        time.sleep(wait)


if __name__ == '__main__':
    try_one() if '--try' in sys.argv else main()
