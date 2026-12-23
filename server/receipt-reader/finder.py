"""Finds the part of a receipt that is about its customer.

PaddleOCR reads a whole photo in a second or two. It loses numbers inside Arabic text, so its words
are only used to see where the address is; the slower model then reads that part and nothing else.
"""

import re
from functools import lru_cache

import numpy as np

SIDE = 1600  # The photo is looked at no larger than this.
# As in packages/shared/src/receipt-text.ts, but anywhere in the line and with room for a misread letter.
ADDRESS = re.compile(r'عنوان|address|deliver to', re.I)
CUSTOMER = re.compile(r'اسم|العميل|تليفون|تلفون|موبايل|محمول|هاتف|\bname\b|customer|phone|mobile|\btel', re.I)
MORE = re.compile(
    r'شارع|منطقة|منطقه|الحي|دور|طابق|شقة|شقه|عمارة|عماره|مبنى|مبني|برج|فيلا|بجوار|جنب|أمام|امام|خلف|أعلى|اعلى|علامة|علامه'
    r'|street|area|location|building|floor|flat|apartment|landmark', re.I)


@lru_cache(maxsize=1)
def engine():
    from rapidocr import LangRec, ModelType, OCRVersion, RapidOCR

    return RapidOCR(params={
        'Global.log_level': 'critical',
        'EngineConfig.onnxruntime.intra_op_num_threads': 2,
        'Rec.lang_type': LangRec.ARABIC,
        'Rec.ocr_version': OCRVersion.PPOCRV5,
        'Rec.model_type': ModelType.MOBILE,
        'Rec.model_path': '/models/arabic_PP-OCRv5_mobile_rec.onnx',
        'Rec.rec_keys_path': '/app/arabic.txt',
    })


def rows(boxes, texts):
    """Boxes side by side are one line: [top, bottom, left, right, height of the letters, words]."""
    found = []
    for box, text in zip(boxes, texts):
        box = np.asarray(box, float)
        (left, top), (right, bottom) = box.min(0), box.max(0)
        # Along the side of the box: a tilted line is taller than its letters.
        found.append([top, bottom, left, right, float(np.linalg.norm(box[3] - box[0])), text])
    found.sort(key=lambda r: r[0] + r[1])
    lines = []
    for r in found:
        last = lines[-1] if lines else None
        if last and abs((r[0] + r[1]) - (last[0] + last[1])) < min(r[4], last[4]):
            last[:] = [min(last[0], r[0]), max(last[1], r[1]), min(last[2], r[2]), max(last[3], r[3]), max(last[4], r[4]), f'{last[5]} {r[5]}']
        else:
            lines.append(r)
    return lines


def customer(lines):
    """The first and the last line about the customer, or None when no line says "address"."""
    at = next((i for i, r in enumerate(lines) if ADDRESS.search(r[5])), None)
    if at is None:
        return None
    first = next((i for i in range(max(0, at - 5), at) if CUSTOMER.search(lines[i][5])), at)
    # The line after the label always: the address may be written under it, or be too long for one line.
    last = min(at + 1, len(lines) - 1)
    while last + 1 < min(len(lines), at + 7) and MORE.search(lines[last + 1][5]):
        last += 1
    last = max([last, *(i for i in range(at + 1, min(len(lines), at + 6)) if CUSTOMER.search(lines[i][5]))])
    return first, last


def find(image):
    """(box to cut out, height of its letters) in the pixels of the photo, or None."""
    small = image.copy()
    small.thumbnail((SIDE, SIDE))
    seen = engine()(np.asarray(small)[:, :, ::-1])
    if seen.boxes is None or not seen.txts:
        return None
    lines = rows(seen.boxes, seen.txts)
    part = customer(lines)
    if part is None:
        return None
    first, last = part
    k = image.width / small.width
    kept = lines[first:last + 1]
    letters = float(np.median([r[4] for r in kept]))
    # A line of room (the model reads tight cuts worse), and the full width of the text: a word the
    # finder missed must not be cut.
    box = (
        min(r[2] for r in lines) - letters, min(r[0] for r in kept) - letters,
        max(r[3] for r in lines) + letters, max(r[1] for r in kept) + letters,
    )
    return tuple(round(v * k) for v in (max(0, box[0]), max(0, box[1]), min(small.width, box[2]), min(small.height, box[3]))), letters * k
