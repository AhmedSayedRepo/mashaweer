"""Finds the parts of a receipt that an order needs: its customer, and what they pay.

PaddleOCR reads a whole photo in seconds. Its Arabic reader loses numbers inside Arabic text, so its
words are only used to see where the address and the total are; the slower model then reads those parts
and nothing else.

PaddleOCR's digit reader gets numbers right and no Arabic. Put together with the Arabic reader's labels,
the two give the mobile and the sum in seconds: first_words(). When the sums add up, the customer's lines
are read again from their places on the photo itself, by_place(), and the model isn't needed at all.
"""

import re
from functools import lru_cache

import numpy as np

SIDE = 1600  # The photo is looked at no larger than this.
SURE = 0.5  # Under this, what a reader says of a box is not believed.
UNREADABLE = 3  # A receipt with fewer sure boxes than this is too blurred or dark for anyone.
# As in packages/shared/src/receipt-text.ts, but anywhere in the line and with room for a misread letter.
# The label has been read "العلوان".
ADDRESS = re.compile(r'عنوان|(?<!\S)العلوان(?!\S)|address|deliver to', re.I)
CUSTOMER = re.compile(r'اسم(?![\u0621-\u064A])|العميل|تليفون|تلفون|موبايل|موبيل|محمول|هاتف|\bname\b|customer|phone|mobile|\btel', re.I)
# A shop prints its own address too. These say whose an address is, and where the shop's own lines end.
THEIRS = re.compile(r'العميل|الاسم|المستلم|\bname\b|customer|guest', re.I)
# The customer's own line, also when the word runs into the name.
CALLED = re.compile(r'(?<!\S)(?:اسم )?العميل')
THEIR_ADDRESS = re.compile(r'عنوان (?:العميل|التوصيل)|(?:delivery|customer) address|deliver to', re.I)
SHOP_ADDRESS = re.compile(r'عنواننا|عنوان (?:ال)?(?:فرع|محل|شركة|صيدلية|مطعم)|(?:shop|store|branch) address', re.I)
BILL = re.compile(r'فاتورة|فاتوره|بون|تاريخ|كاشير|اوردر|أوردر|رقم الطلب|invoice|receipt|order|check|\bdate\b|cashier', re.I)
TOTAL = re.compile(r'جمالي|جمالى|الصاف[يى]|المطلوب|المستحق|\btotal\b|\bnet\b|amount due', re.I)
NOT_TOTAL = re.compile(
    r'sub ?total|جمال[يى] (?:الخصم|الضريب|قبل)|\bdisc|itens|\bitems|\bsold\b|www|عدد|الصنف|الكمية|الكميه|السعر|سعر|البيان'
    r'|\bqty\b|\bprice\b|\bitem\b|description|(?:total|without) (?:tax|vat)', re.I)
# The header of the items. The customer's lines end before it, also when it says "Item Name".
ITEMS = re.compile(r'الصنف|الكمية|الكميه|السعر|البيان|\bqt[yv]\b|\bprice\b|\bitems?\b|description', re.I)
# The courier collects الصافي, so it comes first. Without it: what is paid after the discount and the taxes.
FINAL = (re.compile(r'الصاف[يى]'), re.compile(r'المطلوب|المستحق|\bdue\b|\bfinal\b|\bgrand\b|النهائ[يى]', re.I))
# "م. التوصيل" is short for مصاريف التوصيل.
DELIVERY = re.compile(
    r'(?:(?:خدم[ةه]|رسوم|مصاريف|مصروفات) |(?<![\u0621-\u064A])م ?[./] ?)(?:ال)?(?:توصي?ل|دليفر)|delivery (?:fee|charge|service)', re.I)
# "أجل 900" under the total: what was put on the customer's account, so it isn't collected.
CREDIT = re.compile(r'(?<![^\W\d_])(?:ال)?[أإآا]جل[ةه]?(?![^\W\d_])')
MORE = re.compile(
    r'شارع|منطقة|منطقه|الح[يى]|دور|طابق|شقة|شقه|عمارة|عماره|مبنى|مبني|برج|فيلا|بجوار|جنب|أمام|امام|خلف|أعلى|اعلى|علامة|علامه'
    r'|street|area|location|building|floor|flat|apartment|landmark', re.I)


@lru_cache(maxsize=1)
def engine():
    from rapidocr import LangRec, ModelType, OCRVersion, RapidOCR

    return RapidOCR(params={
        'Global.log_level': 'critical',
        'Global.text_score': 0.0,  # sure() does it, and by_place() wants every box.
        'EngineConfig.onnxruntime.intra_op_num_threads': 2,
        'Rec.lang_type': LangRec.ARABIC,
        'Rec.ocr_version': OCRVersion.PPOCRV5,
        'Rec.model_type': ModelType.MOBILE,
        'Rec.model_path': '/models/arabic_PP-OCRv5_mobile_rec.onnx',
        'Rec.rec_keys_path': '/app/arabic.txt',
    })


@lru_cache(maxsize=1)
def digits():
    """The default model: it comes with the package, and reads Latin letters and digits only."""
    from rapidocr import RapidOCR

    return RapidOCR(params={'Global.log_level': 'critical', 'EngineConfig.onnxruntime.intra_op_num_threads': 2})


def look(image):
    """The photo made smaller, and what the Arabic reader saw on it."""
    small = image.copy()
    small.thumbnail((SIDE, SIDE))
    return small, engine()(np.asarray(small)[:, :, ::-1])


def sure(seen):
    """The boxes and their texts that the Arabic reader is sure enough of."""
    if seen.boxes is None:
        return [], []
    kept = [i for i, score in enumerate(seen.scores) if score >= SURE]
    return [seen.boxes[i] for i in kept], [seen.txts[i] for i in kept]


def unreadable(looked):
    """Too blurred or too dark: the reader is sure of next to nothing on it."""
    return len(sure(looked[1])[0]) < UNREADABLE


def written(image, looked):
    """The box around everything the reader is sure of, in the pixels of the photo, or None: the paper
    without what lies around it, so that its letters stay larger in what the model is shown."""
    small, seen = looked
    boxes, _ = sure(seen)
    if not len(boxes):
        return None
    points = np.asarray(boxes, float).reshape(-1, 2)
    (left, top), (right, bottom) = points.min(0), points.max(0)
    room = (bottom - top) * 0.05 + 20  # The finder may have missed a line at either end.
    k = image.width / small.width
    return tuple(round(v * k) for v in (max(0, left - room), max(0, top - room), min(small.width, right + room), min(small.height, bottom + room)))


def rows(boxes, texts, rtl=False):
    """Boxes side by side are one line: [top, bottom, left, right, height of the letters, words].
    With rtl the words of a line go from the right, as they are read."""
    found = []
    for box, text in zip(boxes, texts):
        box = np.asarray(box, float)
        (left, top), (right, bottom) = box.min(0), box.max(0)
        # Along the side of the box: a tilted line is taller than its letters.
        found.append([top, bottom, left, right, float(np.linalg.norm(box[3] - box[0])), [(right, text)]])
    found.sort(key=lambda r: r[0] + r[1])
    lines = []
    for r in found:
        last = lines[-1] if lines else None
        if last and abs((r[0] + r[1]) - (last[0] + last[1])) < min(r[4], last[4]):
            last[:] = [min(last[0], r[0]), max(last[1], r[1]), min(last[2], r[2]), max(last[3], r[3]), max(last[4], r[4]), last[5] + r[5]]
        else:
            lines.append(r)
    for line in lines:
        words = sorted(line[5], key=lambda w: -w[0]) if rtl else line[5]
        line[5] = ' '.join(text for _, text in words)
    return lines


def owner(texts, at):
    """How sure it is that the address in this line is the customer's. Under 0 it is the shop's."""
    if SHOP_ADDRESS.search(texts[at]):
        return -5
    sure = 5 if THEIR_ADDRESS.search(texts[at]) else 0
    if any(THEIRS.search(t) for t in texts[max(0, at - 5):at + 1]):
        sure += 2
    else:
        theirs = next((i for i in range(at + 1, min(len(texts), at + 4)) if THEIRS.search(texts[i])), None)
        if theirs:
            sure += -2 if any(BILL.search(t) for t in texts[at + 1:theirs]) else 1
    # The shop's name and address come before the number and the date of the receipt, or at the very end.
    if any(BILL.search(t) for t in texts[:at]):
        sure += 1
    elif any(BILL.search(t) for t in texts[at + 1:]):
        sure -= 1
    if any(TOTAL.search(t) and not NOT_TOTAL.search(t) for t in texts[:at]):
        sure -= 1
    # Some receipts name the customer at the top and print their address under the sums.
    if any(CALLED.search(t) for t in texts[:max(0, at - 5)]):
        sure += 1
    return sure


def customer(lines):
    """The first and the last line about the customer, or None when no line has their address."""
    texts = [r[5] for r in lines]
    sure = {i: owner(texts, i) for i, t in enumerate(texts) if ADDRESS.search(t)}
    at = max(sure, key=lambda i: (sure[i], -i), default=None)
    if at is None or sure[at] < 0:
        # Their own label was misread, or there is none: what follows the name, if it looks like an address.
        return next(((i, min(i + 4, len(lines) - 1)) for i, t in enumerate(texts)
                     if THEIRS.search(t) and any(MORE.search(u) for u in texts[i + 1:i + 5])), None)
    first = next((i for i in range(max(0, at - 5), at) if CUSTOMER.search(texts[i])), at)
    # The name is over the mobile. When its label was misread, take that line too.
    if not any(THEIRS.search(t) for t in texts[first:at + 1]):
        first = max(0, first - 1)
    # The line after the label always: the address may be written under it, or be too long for one line.
    end = next((i for i in range(at + 1, len(lines)) if ITEMS.search(texts[i])), len(lines))
    last = min(at + 1, end - 1)
    while last + 1 < min(end, at + 7) and MORE.search(texts[last + 1]):
        last += 1
    last = max([last, *(i for i in range(at + 1, min(end, at + 6)) if CUSTOMER.search(texts[i]))])
    return first, last


def named_above(lines, part):
    """The customer's name line when it is far over the rest of their lines, or None."""
    first, last = part
    if any(CALLED.search(r[5]) or THEIRS.search(r[5]) for r in lines[first:last + 1]):
        return None
    return next((i for i in range(first) if CALLED.search(lines[i][5])), None)


def total(lines):
    """The first and the last line that say what the customer pays, or None."""
    best = None
    for i, r in enumerate(lines):
        final = next((len(FINAL) - n for n, words in enumerate(FINAL) if words.search(r[5])), 0)
        if not final and (not TOTAL.search(r[5]) or NOT_TOTAL.search(r[5])):
            continue
        if best is None or final >= best[0]:
            best = final, i
    if best is None:
        return None
    i = best[1]
    # With the delivery service just above, from the line before it: the sum before delivery.
    first = next((max(0, j - 1) for j in range(max(0, i - 4), i) if DELIVERY.search(lines[j][5])), i)
    # The number may be a line of its own, under the word.
    last = i if re.search(r'\d', lines[i][5]) else min(i + 1, len(lines) - 1)
    # Sold on credit: that line is a little below, after the previous balance.
    for j in range(i + 1, min(i + 6, len(lines))):
        if CREDIT.search(lines[j][5]):
            last = j if re.search(r'\d', lines[j][5]) else min(j + 1, len(lines) - 1)
    return first, last


# A box with nothing but a number in it, with its commas and points.
A_NUMBER = re.compile(r'^[\d\s.,:/+\-]*\d[\d\s.,:/+\-]*$')
ARABIC = re.compile(r'[\u0621-\u064A]')
# For the quick reading only, where the sums must add up as well: "نوصيل" and "تودسيل" are delivery.
BALANCE = re.compile(r'رصيد')
NEARLY_DELIVERY = re.compile(r'وصي?ل|ودسيل|دليفر|delivery', re.I)
GROSS = re.compile(r'جمال[يى]|sub ?total', re.I)
MONEY = re.compile(r'\d{1,3}(?:[.,]{1,2}\d{3})*\.\d{2}(?!\d)')


# The word over a customer's mobile. What lies beside the receipt in the photo can share its line.
PHONE = re.compile(r'(?:رقم )?(?:ال)?(?:تليفون|تلفون|موبايل|موبيل|محمول|هاتف)')


def from_its_label(text):
    # The label's first letter is easily lost: "ليفون".
    text = re.sub(r'(?<!\S)ليفون', 'تليفون', text)
    found = PHONE.search(text)
    return text[found.start():] if found else text


def numbers_on(picture, boxes):
    """What the digit reader makes of boxes already found. Finding them again would cost as much as
    reading them."""
    if not len(boxes):
        return []
    reader = digits()
    return reader.recognize_txt(reader.crop_text_regions(picture, boxes)).txts


def both(texts, numbers):
    """One text for each box: the digit reader's numbers, the Arabic reader's words."""
    return [n if A_NUMBER.match(n) and not ARABIC.search(t) else t for t, n in zip(texts, numbers)]


def sum_in(text):
    """The sum on a line, in pounds, or None. 7.315.40 is 7315.40: a comma is often read as a point."""
    found = MONEY.findall(text)
    return round(float(re.sub(r'[.,]+(?=\d{3})', '', found[-1])), 2) if found else None


def sums(texts):
    """The lines for the order's money, written again as they are certain, or [] when they are not.
    The Arabic reader misses or misspells many of the small labels, so a sum counts only when the
    numbers themselves agree."""
    money = [sum_in(t) for t in texts]
    delivery = [i for i, t in enumerate(texts) if NEARLY_DELIVERY.search(t)]
    if delivery:
        # The sum before delivery, the delivery, and what is paid: three sums one after the other. The
        # word may be on its own line beside them, when the receipt is held at a slant.
        # Two items add up to their total too, so the fee must be the sum beside the word; of equals the
        # lowest on the receipt.
        lines = [(i, m) for i, m in enumerate(money) if m and not CREDIT.search(texts[i])]
        found = [(min(abs(at - i) for i in delivery), -at, before, fee, net)
                 for (_, before), (at, fee), (_, net) in zip(lines, lines[1:], lines[2:])
                 if fee < before and net in (round(before + fee, 2), before)]
        if not found or min(found)[0] > 1:
            return []
        _, _, before, fee, net = min(found)
        return [f'الإجمالي {before:.2f}', f'خدمة توصيل {fee:.2f}', f'الصافي {net:.2f}']
    # No delivery was read: "الإجمالي" and the same sum again right under it. Not "الصافي": what was
    # paid repeats that one, with the delivery still in it.
    for i, t in enumerate(texts[:-1]):
        if GROSS.search(t) and not NOT_TOTAL.search(t) and money[i] and money[i + 1] == money[i] and not CREDIT.search(texts[i + 1]):
            return [f'الصافي {money[i]:.2f}']
    return []


def settled(lines, certain):
    """Whether the model can leave the money out: the sums add up, and nothing but the paid sum is printed
    after it. A sale on credit has its balances there."""
    if not certain or any(CREDIT.search(t) or BALANCE.search(t) for t in lines):
        return False
    money = [sum_in(t) for t in lines]
    paid = sum_in(certain[-1])
    return paid in money and all(m == paid for m in money[money.index(paid) + 1:] if m)


def first_words(looked):
    """The receipt's text as the two PaddleOCR readers have it, good for the mobile and the sum and for
    nothing else, and the money lines when they are settled. packages/shared/src/receipt-text.ts reads
    the text like the model's."""
    small, arabic = looked
    picture = np.asarray(small)[:, :, ::-1]
    boxes, texts = sure(arabic)
    lines = [from_its_label(r[5]) for r in rows(boxes, both(texts, numbers_on(picture, boxes)), rtl=True)]
    certain = sums(lines)
    credit = [f'اجل {sum_in(t):.2f}' for t in lines if CREDIT.search(t) and sum_in(t)] if certain else []
    # Every other line about money goes: a sum that nothing confirms must not be written in the order.
    others = [t for t in lines if not (TOTAL.search(t) or NEARLY_DELIVERY.search(t) or CREDIT.search(t))]
    return '\n'.join(others + certain + credit), certain if settled(lines, certain) else []


# A district is one letter.
ONE_LETTER = re.compile(r'^[\u0621-\u064A]ـ?$')
# The name's label as it has been misread: "الامسم", "الالسم".
NAME_LABEL = re.compile(r'^ال[اإأ]\w?سم(?!\w)')
ADDRESS_LABEL = re.compile(r'^العلوان(?!\S)')


def again(photo, boxes):
    """What the two readers make of these boxes, cut from the photo: (text, how sure) for each."""
    reader = engine()
    crops = reader.crop_text_regions(photo, boxes)
    words = reader.recognize_txt(crops)
    return list(zip(both(words.txts, digits().recognize_txt(crops).txts), words.scores))


def by_place(image, looked):
    """The customer's lines, each box read again where it is on the photo itself, or None when they aren't
    found. The letters are larger there than in the picture that was looked at, and a letter alone isn't
    thrown out for being unsure: that is how a district is written."""
    small, seen = looked
    lines = rows(*sure(seen), rtl=True)
    for line in lines:  # With these labels put right, the name above the address is found too.
        line[5] = NAME_LABEL.sub('الاسم', re.sub(r'(?<!\S)ليفون', 'تليفون', line[5]))
    part = customer(lines)
    if part is None:
        return None
    name = named_above(lines, part)
    spans = [(lines[part[0]][0], lines[part[1]][1]), *([] if name is None else [(lines[name][0], lines[name][1])])]
    at = [i for i, box in enumerate(seen.boxes) if any(top <= box[:, 1].mean() <= bottom for top, bottom in spans)]
    photo = np.asarray(image)[:, :, ::-1]
    new = again(photo, (seen.boxes[at] * (image.width / small.width)).astype(np.float32))
    boxes, texts = [], []
    for i, (text, score) in zip(at, new):
        if seen.scores[i] >= SURE and score < seen.scores[i] and not A_NUMBER.match(text):
            text, score = seen.txts[i], seen.scores[i]
        if score >= SURE or A_NUMBER.match(text) or ONE_LETTER.match(text.strip()):
            boxes.append(seen.boxes[i])
            texts.append(text)
    found = [ADDRESS_LABEL.sub('العنوان', NAME_LABEL.sub('الاسم', from_its_label(r[5]))) for r in rows(boxes, texts, rtl=True)]
    # An address label with nothing beside it: the model reads that receipt.
    return found if any(re.search(r'(?:عنوان|address)\W*\w', line, re.I) for line in found) else None


def find(image, looked=None, paid=False):
    """(boxes to cut out from top to bottom, height of the letters) in the pixels of the photo, or None.
    With `paid` the money is known already, and only the customer's part is cut."""
    small, seen = looked or look(image)
    lines = rows(*sure(seen))
    if not lines:
        return None
    part = customer(lines)
    if part is None:
        return None
    # Without its word the total is still near the end, where the finder may have missed whole lines.
    pays = total(lines) or (max(part[1], len(lines) - 6), len(lines) - 1)
    missed = 0 if total(lines) else 2
    parts = [part] if paid else sorted([part, pays])
    name = named_above(lines, part)
    if name is not None:  # The name first and the address right under it: that is how they are told apart.
        parts = [(name, name), part, *([] if paid else [pays])]
    k = image.width / small.width
    letters = float(np.median([r[4] for r in lines[part[0]:part[1] + 1]]))
    # The full width of the text: a word the finder missed must not be cut.
    left, right = min(r[2] for r in lines) - letters, max(r[3] for r in lines) + letters
    boxes = []
    for a, b in parts:
        # A line of room (the model reads tight cuts worse).
        top, bottom = min(r[0] for r in lines[a:b + 1]) - letters, max(r[1] for r in lines[a:b + 1]) + letters
        if (a, b) == pays:
            bottom += missed * letters * 1.5
        if boxes and top <= boxes[-1][1] and bottom >= boxes[-1][0]:
            boxes[-1] = [min(boxes[-1][0], top), max(boxes[-1][1], bottom)]
        else:
            boxes.append([top, bottom])
    return [
        tuple(round(v * k) for v in (max(0, left), max(0, top), min(small.width, right), min(small.height, bottom)))
        for top, bottom in boxes
    ], letters * k
