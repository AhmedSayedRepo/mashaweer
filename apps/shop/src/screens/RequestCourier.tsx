import { Body, Button, ErrorText, Field, Panel, Screen, Title, space } from '@mashaweer/mobile';
import { View } from 'react-native';
import type { ReactNode } from 'react';
import { DropoffPicker, MapKey, type Point } from './maps';

export type RequestForm = {
  address: string;
  customerPhone: string;
  customerName: string;
  fee: string;
  orderValue: string;
  location: string;
  note: string;
};

type Props = {
  form: RequestForm;
  onChange: (patch: Partial<RequestForm>) => void;
  pinFound: boolean | null;
  /** The shop's own point; without it (still loading) the map is left out. */
  shop: Point | null;
  pin: Point | null;
  onPick: (p: Point | null) => void;
  /** Saved customers matching the phone or name being typed. */
  suggestions?: ReactNode;
  error: string;
  busy: boolean;
  onSubmit: () => void;
  onBack: () => void;
};

export function RequestCourier({ form, onChange, pinFound, shop, pin, onPick, suggestions, error, busy, onSubmit, onBack }: Props) {
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'للمحلات', action: { label: 'رجوع', onPress: onBack } }}>
      <View style={{ gap: space[2] }}>
        <Title>اطلب طيار</Title>
        <Body muted>الطيارين اللي في الوردية في منطقتك هيشوفوا الطلب على طول، وأول واحد يقبل ييجي يستلم.</Body>
      </View>
      <Panel title="العميل">
        <Field testID="customer-phone-input" label="موبايل العميل" placeholder="اكتب الرقم، ولو العميل محفوظ هيظهر تحت" keyboardType="phone-pad" ltr value={form.customerPhone} onChangeText={(v) => onChange({ customerPhone: v })} />
        <Field label="اسم العميل (اختياري)" value={form.customerName} onChangeText={(v) => onChange({ customerName: v })} />
        {suggestions}
        <Field testID="address-input" label="عنوان التوصيل" placeholder="الشارع، رقم العمارة، الدور، علامة مميزة" value={form.address} onChangeText={(v) => onChange({ address: v })} multiline />
      </Panel>
      <Panel title="مكان العميل (اختياري)">
        {shop ? (
          <>
            <Body muted>{pin ? 'تقدر تسحب الدبوس الأحمر لو محتاج تعدّله.' : 'دوس على الخريطة عند باب العميل، والطيار هيفتح الطريق ليه على طول.'}</Body>
            <DropoffPicker shop={shop} pin={pin} onPick={onPick} />
            <MapKey items={[['shop', 'المحل'], ['customer', 'العميل']]} />
            {pin ? <Button variant="quiet" title="شيل الدبوس" onPress={() => onPick(null)} /> : null}
          </>
        ) : null}
        <Field
          label="أو الصق لوكيشن العميل"
          placeholder="لينك جوجل ماب أو الإحداثيات"
          ltr
          value={form.location}
          onChangeText={(v) => onChange({ location: v })}
          hint={
            pinFound === false
              ? 'مش لاقيين إحداثيات في اللينك ده. اللينكات القصيرة (maps.app.goo.gl) مش بتشتغل لسه، فحط الدبوس على الخريطة.'
              : pinFound
                ? 'تمام، الدبوس اتحط على مكان اللينك.'
                : 'لو العميل بعتلك لوكيشن على واتساب، افتحه وانسخ اللينك.'
          }
        />
      </Panel>
      <Panel title="الفلوس">
        <Field testID="fee-input" label="رسوم التوصيل (للطيار)" keyboardType="numeric" ltr value={form.fee} onChangeText={(v) => onChange({ fee: v })} />
        <Field label="قيمة الأوردر اللي الطيار يحصّلها (اختياري)" keyboardType="numeric" ltr value={form.orderValue} onChangeText={(v) => onChange({ orderValue: v })} />
        <Field label="ملاحظة للطيار (اختياري)" value={form.note} onChangeText={(v) => onChange({ note: v })} />
      </Panel>
      <ErrorText>{error}</ErrorText>
      <Button testID="request-submit" title="اطلب طيار" onPress={onSubmit} loading={busy} />
    </Screen>
  );
}
