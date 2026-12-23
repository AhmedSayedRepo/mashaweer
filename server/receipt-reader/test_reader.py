import base64
import io
import os
import unittest
from unittest import mock

os.environ.update(SUPABASE_URL='http://db', SUPABASE_ANON_KEY='anon', READER_KEY='key')
import reader  # noqa: E402
from PIL import Image  # noqa: E402


def photo(size=(400, 800), **save):
    out = io.BytesIO()
    im = Image.new('RGB', size, 'white')
    im.paste('black', (0, 0, size[0], 40))  # the top
    im.save(out, 'JPEG', **save)
    return out.getvalue()


class Prepare(unittest.TestCase):
    def test_size(self):
        im = Image.open(io.BytesIO(reader.prepare(photo())))
        self.assertAlmostEqual(im.width * im.height / reader.PIXELS, 1, places=1)
        self.assertAlmostEqual(im.height / im.width, 2, places=1)

    def test_turned_photo(self):
        exif = Image.Exif()
        exif[274] = 3  # upside down
        im = Image.open(io.BytesIO(reader.prepare(photo(exif=exif))))
        self.assertLess(im.getpixel((im.width // 2, im.height - 5))[0], 50)
        self.assertGreater(im.getpixel((im.width // 2, 5))[0], 200)


class Once(unittest.TestCase):
    def run_with(self, data, answer='العنوان: شارع 9'):
        sent = []

        def post(url, body, headers=None, timeout=0):
            if url.endswith('/take_receipt'):
                return [{'id': '1', 'photo': base64.b64encode(data).decode()}]
            if url.endswith('/finish_receipt'):
                return sent.append(body)
            return {'choices': [{'message': {'content': answer}}]}

        with mock.patch.object(reader, 'post', post):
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
