import { Body, Button, ErrorText, Field, Panel, Screen, Title, space } from '@mashaweer/mobile';
import { View } from 'react-native';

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
  error: string;
  busy: boolean;
  onSubmit: () => void;
  onBack: () => void;
};

export function RequestCourier({ form, onChange, pinFound, error, busy, onSubmit, onBack }: Props) {
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'للمحلات', action: { label: 'رجوع', onPress: onBack } }}>
      <View style={{ gap: space[2] }}>
        <Title>اطلب طيار</Title>
        <Body muted>الطيارين اللي في الوردية في منطقتك هيشوفوا الطلب على طول، وأول واحد يقبل ييجي يستلم.</Body>
      </View>
      <Panel title="العميل">
        <Field testID="address-input" label="عنوان التوصيل" placeholder="الشارع، رقم العمارة، الدور، علامة مميزة" value={form.address} onChangeText={(v) => onChange({ address: v })} multiline />
        <Field testID="customer-phone-input" label="موبايل العميل" placeholder="01xxxxxxxxx" keyboardType="phone-pad" ltr value={form.customerPhone} onChangeText={(v) => onChange({ customerPhone: v })} />
        <Field label="اسم العميل (اختياري)" value={form.customerName} onChangeText={(v) => onChange({ customerName: v })} />
        <Field
          label="لوكيشن العميل (اختياري)"
          placeholder="الصق لينك جوجل ماب أو الإحداثيات"
          ltr
          value={form.location}
          onChangeText={(v) => onChange({ location: v })}
          hint={
            pinFound === false
              ? 'مش لاقيين إحداثيات في اللينك ده. اللينكات القصيرة (maps.app.goo.gl) مش بتشتغل لسه، فالطيار هيعتمد على العنوان.'
              : pinFound
                ? 'تمام، الطيار هيقدر يفتح الطريق للعميل.'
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
