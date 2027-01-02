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
    if not lines:
        return mock.Mock(boxes=None, txts=None)
    boxes, texts = zip(*lines)
    return mock.Mock(boxes=np.array(boxes, float), txts=texts, scores=(0.9,) * len(texts))


RECEIPT = [
    line(100, 'مطعم أولاد البلد'), line(140, 'فاتورة رقم'), line(180, 'اسم العميل منى'), line(220, 'العنوان شارع جاردينيا'),
    line(260, 'المعادي'), line(300, 'الدور شقة'), line(340, 'بنادول'), line(380, 'الإجمالي'),
]


class Find(unittest.TestCase):
    def find(self, *lines, size=(500, 1000)):
        with mock.patch.object(finder, 'engine', return_value=lambda _: seen(*lines)):
            return finder.find(Image.new('RGB', size))

    def test_the_customers_lines(self):
        [(left, top, right, bottom), _], height = self.find(*RECEIPT)
        self.assertEqual((height, left, right), (20, 80, 420))
        self.assertTrue(160 <= top <= 180, top)  # From the name
        self.assertTrue(320 <= bottom <= 340, bottom)  # to the flat, and not the medicine.

    def test_phone_after_the_address(self):
        [(_, _, _, bottom), _], _ = self.find(*RECEIPT[3:5], line(300, 'تليفون'), line(340, 'بنادول'), *(line(t, 'بنادول') for t in range(380, 700, 40)))
        self.assertTrue(320 <= bottom <= 340, bottom)

    def test_the_items_table_is_not_the_customers(self):
        # "Item Name" heads the items, and is not the name of a customer.
        [(_, _, _, bottom), (_, top, _, _)], _ = self.find(
            line(100, 'الاسم منى'), line(140, 'العنوان 10'), line(180, 'الدور الأرضي'), line(220, 'Qty Price Item Name Total'),
            line(260, 'بنادول'), line(300, 'بنادول'), line(340, 'بنادول'), line(380, 'الصافي 432'),
        )
        self.assertTrue(200 <= bottom <= 220, bottom)
        self.assertGreaterEqual(top, 360)

    def test_the_name_at_the_top_and_the_address_under_the_sums(self):
        # A pharmacy's receipt, its address label read one letter wrong.
        texts = [
            'صيدلية النور', 'Tel:', '01000000001', 'العميلمنى علي', 'البائعهدى', 'الوحدة الكمية', 'CREAM 320.00', 'CREAM',
            'الإجمالى 320.00', 'م. التوصيل: 15.00', 'الصافى 335.00', 'المدفوع 0.00', '01/03/2026', 'طيار', 'العلوان 14 شارع النخيل',
            'برجاء الحفظ', 'للشكاوى', 'شكرا', 'اسماء',
        ]
        at = {t: 100 + 40 * i for i, t in enumerate(texts)}
        boxes, height = self.find(*(line(at[t], t) for t in texts), size=(500, 1000))
        self.assertEqual(height, 20)
        tops = [box[1] for box in boxes]
        # The name, then the address right under it, then the sums, which are higher on the paper.
        self.assertEqual(len(boxes), 3)
        self.assertTrue(at['01000000001'] <= tops[0] <= at['العميلمنى علي'], tops)
        self.assertGreater(tops[1], at['01/03/2026'])
        self.assertTrue(at['CREAM'] <= tops[2] <= at['الإجمالى 320.00'], tops)
        self.assertLess(boxes[1][3], at['اسماء'])

    def test_the_total(self):
        def total(*texts):
            found = finder.total([[0, 0, 0, 0, 0, t] for t in texts])
            return found and texts[found[0]:found[1] + 1]

        self.assertEqual(self.find(*RECEIPT)[0][1], (80, 360, 420, 420))
        self.assertEqual(total('الصنف السعر الإجمالي', 'بنادول 30', 'الإجمالي 30', 'الباقي 0'), ('الإجمالي 30',))
        self.assertEqual(total('الإجمالي 103', 'المطلوب 93', 'Total items 5'), ('المطلوب 93',))
        self.assertEqual(total('الصافى 93', 'المطلوب 5,093'), ('الصافى 93',))
        # With the delivery service in it, from the sum before delivery.
        self.assertEqual(total('بنادول', 'الاجمالى 90', 'خدمه توصيل 25', 'الصافى 115'), ('الاجمالى 90', 'خدمه توصيل 25', 'الصافى 115'))
        self.assertEqual(total('الصافى', '166.00', 'شكرا'), ('الصافى', '166.00'))
        # On credit: down to that line.
        self.assertEqual(total('الصافى 93', 'الرصيد السابق 500', 'اجل 93', 'الرصيد الجديد 593'), ('الصافى 93', 'الرصيد السابق 500', 'اجل 93'))
        self.assertEqual(total('الصافى 93', 'من أجلكم'), ('الصافى 93',))
        self.assertIsNone(total('Sub Total 30', 'عدد الأصناف 3'))

    def test_not_the_shops_address(self):
        own = line(120, 'العنوان شارع النصر')
        [(_, top, _, _), _], _ = self.find(RECEIPT[0], own, *RECEIPT[1:])
        self.assertTrue(160 <= top <= 180, top)
        [(_, top, _, _), _], _ = self.find(*RECEIPT, line(420, 'العنوان شارع النصر'))
        self.assertTrue(160 <= top <= 180, top)
        # Alone: the whole photo is read, and the app decides.
        self.assertIsNone(self.find(RECEIPT[0], own, RECEIPT[1], RECEIPT[7]))

    def test_their_label_misread(self):
        boxes, _ = self.find(*RECEIPT[:1], line(120, 'العنوان شارع النصر'), *RECEIPT[1:3], line(220, 'اعنا نا'), *RECEIPT[5:])
        self.assertTrue(160 <= boxes[0][1] <= 180, boxes)
        self.assertGreaterEqual(boxes[0][3], 320)

    def test_only_the_customer_when_the_money_is_known(self):
        with mock.patch.object(finder, 'engine', return_value=lambda _: seen(*RECEIPT)):
            boxes, _ = finder.find(Image.new('RGB', (500, 1000)), paid=True)
        self.assertEqual(len(boxes), 1)
        self.assertLessEqual(boxes[0][3], 340)

    def test_no_total_reads_to_the_end(self):
        [(_, _, _, bottom)], _ = self.find(*RECEIPT[:7])
        self.assertEqual(bottom, 440)  # The last line it saw ends at 360.

    def test_large_photo_is_cut_in_its_own_pixels(self):
        [(_, top, _, _), _], height = self.find(*RECEIPT, size=(3200, 1600))
        self.assertEqual((height, top), (40, 320))

    def test_label_beside_its_value_is_one_line(self):
        lines = finder.rows(*zip(line(100, 'العنوان', 300, 400), line(104, 'شارع 9', 100, 290), line(140, 'المعادي')))
        self.assertEqual([r[5] for r in lines], ['العنوان شارع 9', 'المعادي'])

    def test_no_address(self):
        self.assertIsNone(self.find(line(100, 'مطعم'), line(140, 'الإجمالي')))


class FirstWords(unittest.TestCase):
    def read(self, arabic, digits=()):
        """`digits`: what the digit reader makes of some of the boxes; the others it reads the same."""
        looked = Image.new('RGB', (500, 1000)), seen(*arabic)
        over = {tuple(box[0]): text for box, text in digits}
        with mock.patch.object(finder, 'numbers_on', return_value=[over.get(tuple(box[0]), text) for box, text in arabic]):
            words, self.paid = finder.first_words(looked)
        return words.split('\n')

    def test_labels_from_one_numbers_from_the_other(self):
        lines = self.read(
            [line(100, 'تليفون', 300, 400), line(100, '01012345666', 100, 290), line(140, 'العنوان شارع 9'),
             line(180, '900.00', 100, 200), line(220, 'خدمه توصيل', 300, 400), line(220, '25.00', 100, 200), line(260, 'اطا', 300, 400), line(260, '925.00', 100, 200)],
            [line(100, 'irorrie', 300, 400), line(100, '01012345678', 100, 290), line(140, '9 Lic'),
             line(180, '900.00', 100, 200), line(220, '25.00', 100, 200), line(260, '925.00', 100, 200)])
        self.assertEqual(lines, ['تليفون 01012345678', 'العنوان شارع 9', '900.00', 'اطا 925.00',
                                 'الإجمالي 900.00', 'خدمة توصيل 25.00', 'الصافي 925.00'])

    def test_money_that_the_model_need_not_read(self):
        sale = [line(100, '900.00'), line(140, 'خدمه توصيل 25.00'), line(180, 'الصافي 925.00'), line(220, 'المدفوع نقدا 925.00')]
        self.read(sale)
        self.assertEqual(self.paid, ['الإجمالي 900.00', 'خدمة توصيل 25.00', 'الصافي 925.00'])
        # A balance or أجل after it: the model reads the totals too.
        for after in ('5,000.00', 'اجل 925.00', 'الرصيد السابق'):
            self.read([*sale, line(260, after)])
            self.assertEqual(self.paid, [], after)
        self.read(sale[:1])
        self.assertEqual(self.paid, [])

    def test_a_keyboard_beside_the_receipt(self):
        lines = self.read([line(100, 'Pos 1', 600, 650), line(100, 'تليفون', 300, 400), line(100, '01012345678', 100, 290)], [])
        self.assertEqual(lines, ['تليفون 01012345678'])

    def test_on_credit(self):
        lines = self.read(
            [line(100, 'الاجمالى 1.200.00'), line(140, '1,200.00'), line(180, 'الرصيد السابق 5,000.00'), line(220, 'اجل 1.200.00')], [])
        self.assertEqual(lines, ['1,200.00', 'الرصيد السابق 5,000.00', 'الصافي 1200.00', 'اجل 1200.00'])

    def test_a_sum_that_nothing_confirms_is_left_out(self):
        # What was paid repeats الصافي, delivery and all.
        self.assertEqual(finder.sums(['الصافي 925.00', 'المدفوع نقدا 925.00']), [])
        self.assertEqual(finder.sums(['خدمه توصيل', 'الصافي 925.00', 'المدفوع نقدا 925.00']), [])
        self.assertEqual(finder.sums(['900.00', 'خدمه توصيل 25.00', 'الصافي 952.00']), [])
        self.assertEqual(finder.sums(['خدمه توصيل 25.00', 'الصافي 925.00']), [])
        self.assertEqual(finder.sums(['الصافي 925.00']), [])
        # The delivery isn't in the sum.
        self.assertEqual(finder.sums(['900.00', 'خدمه توصيل 25.00', '900.00'])[2], 'الصافي 900.00')
        self.assertEqual(self.read([line(100, 'الصافي 925.00')], []), [''])

    def test_the_delivery_word_misspelt_and_on_its_own_line(self):
        lines = self.read([line(100, '900.00'), line(140, '25.00'), line(180, 'حدمه نوصيل'), line(220, 'نقدا 925.00'), line(260, 'الصافي 925.00')], [])
        self.assertEqual(lines[-3:], ['الإجمالي 900.00', 'خدمة توصيل 25.00', 'الصافي 925.00'])

    def test_two_items_that_add_up_are_not_the_delivery(self):
        rows = ['1.15 540.00 لحم 621.00', '1 40.00 عظم 40.00', 'الإجمالي 661.00', 'خدمة توصيل 20.00', 'الصافي 681.00', 'المدفوع نقدا 681.00']
        self.assertEqual(finder.sums(rows), ['الإجمالي 661.00', 'خدمة توصيل 20.00', 'الصافي 681.00'])
        # The real sums unread: the items alone say nothing.
        self.assertEqual(finder.sums([*rows[:2], '661.00', 'خدمة توصيل']), [])

    def test_the_name_is_over_a_mobile_whose_labels_were_misread(self):
        lines = [line(100, 'فاتورة رقم'), line(140, 'كود 5'), line(180, 'الامسم منى'), line(220, 'تليفون 01012345678'),
                 line(260, 'العنوان 9'), line(300, 'الدور 2'), line(340, 'Qty Price Item Name Total'), line(380, 'الإجمالي 90.00')]
        with mock.patch.object(finder, 'engine', return_value=lambda _: seen(*lines)):
            boxes, _ = finder.find(Image.new('RGB', (500, 1000)), paid=True)
        self.assertTrue(160 <= boxes[0][1] <= 180, boxes)

    def test_a_phone_label_without_its_first_letter(self):
        self.assertEqual(self.read([line(100, 'ليفون 01012345678')], []), ['تليفون 01012345678'])

    def test_a_comma_read_as_a_point(self):
        self.assertEqual([finder.sum_in(t) for t in ('7.315.40', '12.,408.00', 'الصافي 7,340.40', 'شقه 32')], [7315.4, 12408.0, 7340.4, None])


class Paper(unittest.TestCase):
    def looked(self, *lines):
        return Image.new('RGB', (500, 1000)), seen(*lines)

    def test_unreadable(self):
        self.assertTrue(finder.unreadable(self.looked()))
        self.assertTrue(finder.unreadable(self.looked(*RECEIPT[:2])))
        self.assertFalse(finder.unreadable(self.looked(*RECEIPT)))

    def test_the_written_part(self):
        left, top, right, bottom = finder.written(Image.new('RGB', (1000, 2000)), self.looked(*RECEIPT))
        self.assertTrue(left < 200 and right > 800, (left, right))
        self.assertTrue(100 < top < 200 and 800 < bottom < 900, (top, bottom))
        self.assertIsNone(finder.written(Image.new('RGB', (1000, 2000)), self.looked()))


class ByPlace(unittest.TestCase):
    """The customer's lines read again from their places, on the photo itself."""

    LINES = [line(100, 'كود 5'), line(140, 'الامسم منى'), line(180, 'ليفون 01012345678'), line(220, 'العنوان', 300, 400), line(220, '317', 200, 290),
             line(260, 'الحى', 300, 400), line(260, 'x', 200, 220), line(300, 'الدور 2 شقه 3'), line(340, 'Qty Price Item Name Total'), line(380, 'بنادول')]

    def read(self, answers=None, lines=LINES, unsure=()):
        """`answers`: what the second look says of some texts, and how sure; the others read the same."""
        looked = seen(*lines)
        looked.scores = tuple(0.3 if t in unsure else 0.9 for t in looked.txts)
        cut = []

        def again(photo, boxes):
            cut.append(boxes)
            tops = [int(box[0][1] / 2) for box in boxes]
            firsts = [next(i for i, (box, _) in enumerate(lines) if box[0][1] == top and box[0][0] == int(left / 2))
                      for top, left in zip(tops, (box[0][0] for box in boxes))]
            return [(answers or {}).get(lines[i][1], (lines[i][1], looked.scores[i])) for i in firsts]

        with mock.patch.object(finder, 'again', again):
            found = finder.by_place(Image.new('RGB', (1000, 2000)), (Image.new('RGB', (500, 1000)), looked))
        self.cut = cut
        return found

    def test_a_district_of_one_letter_is_not_thrown_out(self):
        self.assertEqual(self.read({'x': ('و', 0.2)}, unsure=('x',)),
                         ['الاسم منى', 'تليفون 01012345678', 'العنوان 317', 'الحى و', 'الدور 2 شقه 3'])
        # Cut from the photo, which is twice the size of the picture that was looked at, and not the items.
        self.assertEqual(self.cut[0][0][0].tolist(), [200, 280])
        self.assertEqual(len(self.cut[0]), 7)

    def test_the_first_reading_stays_when_the_second_is_less_sure(self):
        self.assertIn('الدور 2 شقه 3', self.read({'الدور 2 شقه 3': ('الدو 7', 0.6), 'x': ('و', 0.6)}))
        # Unsure both times, and more than a letter: left out.
        self.assertIn('الحى', self.read({'x': ('اا', 0.2)}, unsure=('x',)))

    def test_nothing_when_the_customer_is_not_found(self):
        self.assertIsNone(self.read(lines=[line(100, 'مطعم'), line(140, 'الإجمالي')]))
        # The label with nothing beside it: the model reads it.
        self.assertIsNone(self.read(lines=[line(100, 'الاسم منى'), line(140, 'العنوان'), line(180, 'الدور 2')]))


@mock.patch.object(finder, 'find', return_value=None)
class Prepare(unittest.TestCase):
    def test_size(self, _):
        im = Image.open(io.BytesIO(reader.prepare(photo((1200, 2400)))[0]))
        self.assertAlmostEqual(im.width * im.height / reader.PIXELS, 1, places=1)
        self.assertAlmostEqual(im.height / im.width, 2, places=1)

    def test_turned_photo(self, _):
        exif = Image.Exif()
        exif[274] = 3  # upside down
        im = Image.open(io.BytesIO(reader.prepare(photo(exif=exif))[0]))
        self.assertLess(im.getpixel((im.width // 2, im.height - 5))[0], 50)
        self.assertGreater(im.getpixel((im.width // 2, 5))[0], 200)


    def test_found_part_only(self, find):
        for line, size in ((128, (200, 40)), (24, (400, 80))):  # Smaller, but never larger.
            find.return_value = [(0, 0, 400, 80)], line
            self.assertEqual(Image.open(io.BytesIO(reader.prepare(photo())[0])).size, size)

    def test_the_parts_are_one_picture(self, find):
        find.return_value = [(0, 0, 400, 20), (0, 700, 400, 740)], 64
        im = Image.open(io.BytesIO(reader.prepare(photo())[0]))
        self.assertEqual(im.size, (400, 60))
        self.assertLess(im.getpixel((200, 5))[0], 50)
        self.assertGreater(im.getpixel((200, 50))[0], 200)

    def test_broken_finder_reads_the_whole_photo(self, find):
        find.side_effect = RuntimeError
        im = Image.open(io.BytesIO(reader.prepare(photo())[0]))
        self.assertAlmostEqual(im.height / im.width, 2, places=1)


@mock.patch.object(finder, 'unreadable', new=lambda _: False)
@mock.patch.object(finder, 'written', new=lambda *_: None)
class Once(unittest.TestCase):
    def run_with(self, data, answer='العنوان: شارع 9', note=lambda _: None):
        sent = []

        def post(url, body, headers=None, timeout=0):
            if url.endswith('/take_receipt'):
                return [{'id': '1', 'photo': base64.b64encode(data).decode()}]
            if url.endswith('/finish_receipt'):
                return sent.append(body)
            if url.endswith('/note_receipt'):
                return note(body)
            return {'choices': [{'message': {'content': answer}}]}

        with mock.patch.object(reader, 'post', post), mock.patch.object(finder, 'find', return_value=None), \
             mock.patch.object(finder, 'look'), mock.patch.object(finder, 'by_place', return_value=None), \
             mock.patch.object(finder, 'first_words', return_value=('تليفون 01012345678', ['الصافي 90.00'])):
            self.assertTrue(reader.once())
        return sent

    def test_reads(self):
        self.assertEqual(self.run_with(photo(), '<think>\n</think>\nالعنوان: شارع 9'), [{'p_key': 'key', 'p_id': '1', 'p_words': 'العنوان: شارع 9'}])

    def test_the_money_lines_follow_the_models_text(self):
        def post(url, body, headers=None, timeout=0):
            return {'choices': [{'message': {'content': 'العنوان: شارع 9'}}]}

        words = ('', ['الصافي 90.00'])
        with mock.patch.object(reader, 'post', post), mock.patch.object(finder, 'look'), mock.patch.object(finder, 'first_words', return_value=words), \
             mock.patch.object(finder, 'by_place', return_value=None):
            with mock.patch.object(finder, 'find', return_value=([(0, 0, 400, 80)], 40)) as find:
                self.assertEqual(reader.read(photo(), lambda _: None), 'العنوان: شارع 9\nالصافي 90.00')
                self.assertTrue(find.call_args.args[2])
            # No customer found: the whole photo is read, with its own totals.
            with mock.patch.object(finder, 'find', return_value=None):
                self.assertEqual(reader.read(photo(), lambda _: None), 'العنوان: شارع 9')

    def test_no_model_when_the_lines_are_read_from_their_places(self):
        words = ('', ['الصافي 90.00'])
        with mock.patch.object(reader, 'post', side_effect=AssertionError), mock.patch.object(finder, 'look'), \
             mock.patch.object(finder, 'first_words', return_value=words), mock.patch.object(finder, 'by_place', return_value=['العنوان 9']):
            self.assertEqual(reader.read(photo(), lambda _: None), 'العنوان 9\nالصافي 90.00')

    def test_the_model_reads_when_the_money_is_not_certain(self):
        with mock.patch.object(reader, 'post', return_value={'choices': [{'message': {'content': 'العنوان: شارع 9'}}]}), \
             mock.patch.object(finder, 'look'), mock.patch.object(finder, 'first_words', return_value=('', [])), \
             mock.patch.object(finder, 'find', return_value=None), mock.patch.object(finder, 'by_place', side_effect=AssertionError):
            self.assertEqual(reader.read(photo(), lambda _: None), 'العنوان: شارع 9')

    def test_the_model_is_not_waited_for_long(self):
        asked = []

        def post(url, body, headers=None, timeout=0):
            asked.append((body['max_tokens'], timeout))
            return {'choices': [{'message': {'content': ''}}]}

        with mock.patch.object(reader, 'post', post):
            for found in (([(0, 0, 400, 80)], 40), None):
                with mock.patch.object(finder, 'find', return_value=found):
                    reader.read(photo())
        self.assertEqual(asked, [(400, 90), (800, 90)])

    def test_the_first_reading_is_brought_first(self):
        noted = []
        self.run_with(photo(), note=noted.append)
        self.assertEqual(noted, [{'p_key': 'key', 'p_id': '1', 'p_words': 'تليفون 01012345678'}])

    def test_a_database_without_first_readings(self):
        # note_receipt isn't there yet: the model's reading still arrives.
        sent = self.run_with(photo(), note=mock.Mock(side_effect=OSError))
        self.assertEqual(sent[0]['p_words'], 'العنوان: شارع 9')

    def test_a_blurred_photo_is_said_at_once(self):
        with mock.patch.object(finder, 'unreadable', new=lambda _: True), mock.patch.object(finder, 'look'), \
             mock.patch.object(reader, 'post', side_effect=AssertionError):
            self.assertEqual(reader.read(photo(), lambda _: None), 'UNCLEAR')

    def test_something_when_the_model_does_not_answer(self):
        with mock.patch.object(reader, 'post', side_effect=TimeoutError), mock.patch.object(finder, 'look'), \
             mock.patch.object(finder, 'first_words', return_value=('', [])), mock.patch.object(finder, 'find', return_value=None):
            with mock.patch.object(finder, 'by_place', return_value=['العنوان 9']):
                self.assertEqual(reader.read(photo(), lambda _: None), 'العنوان 9')
            # Nothing found there either: the receipt is given up, as before.
            with mock.patch.object(finder, 'by_place', return_value=None), self.assertRaises(TimeoutError):
                reader.read(photo(), lambda _: None)

    def test_bad_photo_is_given_up(self):
        self.assertEqual(self.run_with(b'\xff\xd8\xff junk')[0]['p_words'], None)

    def test_nothing_waiting(self):
        with mock.patch.object(reader, 'post', return_value=[]):
            self.assertFalse(reader.once())

    def test_asks_less_often_when_quiet(self):
        self.assertEqual(reader.pause(0), 3)
        self.assertEqual(reader.pause(599), 3)
        self.assertEqual(reader.pause(600), 8)


if __name__ == '__main__':
    unittest.main()
