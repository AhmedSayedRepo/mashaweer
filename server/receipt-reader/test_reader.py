import base64
import io
import os
import unittest
from unittest import mock

os.environ.update(SUPABASE_URL='http://db', SUPABASE_ANON_KEY='anon', READER_KEY='key')
import finder  # noqa: E402
import numpy as np  # noqa: E402
import reader  # noqa: E402
from PIL import Image  # noqa: E402


def photo(size=(400, 800), **save):
    out = io.BytesIO()
    im = Image.new('RGB', size, 'white')
    im.paste('black', (0, 0, size[0], 40))  # the top
    im.save(out, 'JPEG', **save)
    return out.getvalue()


def line(top, text, left=100, right=400, height=20):
    """A box as PaddleOCR gives it: its four corners, from the top left."""
    return [[left, top], [right, top], [right, top + height], [left, top + height]], text


def seen(*lines):
    boxes, texts = zip(*lines)
    return mock.Mock(boxes=np.array(boxes, float), txts=texts)


RECEIPT = [
    line(100, 'مطعم أولاد البلد'), line(140, 'فاتورة رقم'), line(180, 'اسم العميل منى'), line(220, 'العنوان شارع جاردينيا'),
    line(260, 'المعادي'), line(300, 'الدور شقة'), line(340, 'بنادول'), line(380, 'الإجمالي'),
]


class Find(unittest.TestCase):
    def find(self, *lines, size=(500, 1000)):
        with mock.patch.object(finder, 'engine', return_value=lambda _: seen(*lines)):
            return finder.find(Image.new('RGB', size))

    def test_the_customers_lines_only(self):
        (left, top, right, bottom), height = self.find(*RECEIPT)
        self.assertEqual((height, left, right), (20, 80, 420))
        self.assertTrue(160 <= top <= 180, top)  # From the name
        self.assertTrue(320 <= bottom <= 340, bottom)  # to the flat, and not the medicine.

    def test_phone_after_the_address(self):
        (_, _, _, bottom), _ = self.find(*RECEIPT[3:5], line(300, 'تليفون'), line(340, 'بنادول'))
        self.assertTrue(320 <= bottom <= 340, bottom)

    def test_large_photo_is_cut_in_its_own_pixels(self):
        (_, top, _, _), height = self.find(*RECEIPT, size=(3200, 1600))
        self.assertEqual((height, top), (40, 320))

    def test_label_beside_its_value_is_one_line(self):
        lines = finder.rows(*zip(line(100, 'العنوان', 300, 400), line(104, 'شارع 9', 100, 290), line(140, 'المعادي')))
        self.assertEqual([r[5] for r in lines], ['العنوان شارع 9', 'المعادي'])

    def test_no_address(self):
        self.assertIsNone(self.find(line(100, 'مطعم'), line(140, 'الإجمالي')))


@mock.patch.object(finder, 'find', return_value=None)
class Prepare(unittest.TestCase):
    def test_size(self, _):
        im = Image.open(io.BytesIO(reader.prepare(photo((1200, 2400)))))
        self.assertAlmostEqual(im.width * im.height / reader.PIXELS, 1, places=1)
        self.assertAlmostEqual(im.height / im.width, 2, places=1)

    def test_turned_photo(self, _):
        exif = Image.Exif()
        exif[274] = 3  # upside down
        im = Image.open(io.BytesIO(reader.prepare(photo(exif=exif))))
        self.assertLess(im.getpixel((im.width // 2, im.height - 5))[0], 50)
        self.assertGreater(im.getpixel((im.width // 2, 5))[0], 200)


    def test_found_part_only(self, find):
        for line, size in ((128, (200, 40)), (24, (400, 80))):  # Smaller, but never larger.
            find.return_value = (0, 0, 400, 80), line
            self.assertEqual(Image.open(io.BytesIO(reader.prepare(photo()))).size, size)

    def test_broken_finder_reads_the_whole_photo(self, find):
        find.side_effect = RuntimeError
        im = Image.open(io.BytesIO(reader.prepare(photo())))
        self.assertAlmostEqual(im.height / im.width, 2, places=1)


class Once(unittest.TestCase):
    def run_with(self, data, answer='العنوان: شارع 9'):
        sent = []

        def post(url, body, headers=None, timeout=0):
            if url.endswith('/take_receipt'):
                return [{'id': '1', 'photo': base64.b64encode(data).decode()}]
            if url.endswith('/finish_receipt'):
                return sent.append(body)
            return {'choices': [{'message': {'content': answer}}]}

        with mock.patch.object(reader, 'post', post), mock.patch.object(finder, 'find', return_value=None):
            self.assertTrue(reader.once())
        return sent

    def test_reads(self):
        self.assertEqual(self.run_with(photo(), '<think>\n</think>\nالعنوان: شارع 9'), [{'p_key': 'key', 'p_id': '1', 'p_words': 'العنوان: شارع 9'}])

    def test_bad_photo_is_given_up(self):
        self.assertEqual(self.run_with(b'\xff\xd8\xff junk')[0]['p_words'], None)

    def test_nothing_waiting(self):
        with mock.patch.object(reader, 'post', return_value=[]):
            self.assertFalse(reader.once())


if __name__ == '__main__':
    unittest.main()
