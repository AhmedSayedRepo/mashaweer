import { Body, Button, ErrorText, Field, Panel, Screen, StatusNote, Title, space } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import { View } from 'react-native';

export type ShopForm = { name: string; category: string; phone: string; address: string };

type Props = {
  form: ShopForm;
  onChange: (patch: Partial<ShopForm>) => void;
  located: boolean;
  locating: boolean;
  onLocate: () => void;
  zonePicker: ReactNode;
  /** Shops that added this number as an employee. */
  invites: { id: string; shop_name: string }[];
  onJoin: (id: string) => void;
  error: string;
  busy: boolean;
  onSubmit: () => void;
  /** Back to the sign-in page, without registering. */
  onBack: () => void;
};

export function ShopRegister({ form, onChange, located, locating, onLocate, zonePicker, invites, onJoin, error, busy, onSubmit, onBack }: Props) {
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'للمحلات', onBack }}>
      {invites.map((i) => (
        <Panel key={i.id} title={`بتشتغل في ${i.shop_name}؟`}>
          <Body muted>صاحب المحل ضاف رقمك. لو وافقت هتطلب طيارين وتتابع أوردرات المحل من هنا.</Body>
          <Button testID="join-shop" title="أيوه، ادخل المحل" onPress={() => onJoin(i.id)} loading={busy} />
        </Panel>
      ))}
      <View style={{ gap: space[2] }}>
        <Title>سجّل محلك</Title>
        <Body muted>بعد التسجيل الإدارة هتكلمك تتفقوا على الاشتراك وتفعّل الحساب.</Body>
      </View>

      <Panel title="بيانات المحل">
        <Field testID="shop-name" label="اسم المحل" value={form.name} onChangeText={(name) => onChange({ name })} />
        <Field
          testID="shop-category"
          label="نوع النشاط"
          placeholder="صيدلية، مطعم..."
          value={form.category}
          onChangeText={(category) => onChange({ category })}
        />
        <Field
          testID="shop-phone"
          label="تليفون المحل (اختياري)"
          hint="لو مختلف عن رقم موبايلك."
          keyboardType="phone-pad"
          ltr
          value={form.phone}
          onChangeText={(phone) => onChange({ phone })}
        />
      </Panel>

      <Panel title="مكان المحل">
        {located ? (
          <StatusNote tone="success" title="اتحدد مكان المحل">
            لو اتحركت من المحل، حدده تاني وإنت جوه.
          </StatusNote>
        ) : (
          <Body muted>الطيار هيوصل للمكان ده، فحدده وإنت جوه المحل.</Body>
        )}
        <Button
          testID="use-location"
          variant="secondary"
          title={located ? 'حدد المكان تاني' : 'حدد مكان المحل من موبايلي'}
          onPress={onLocate}
          loading={locating}
        />
        <Field
          testID="shop-address"
          label="العنوان (اختياري)"
          placeholder="الشارع، علامة مميزة"
          hint="لما تحدد المكان بنكتب أقرب مكان معروف. زوّد عليه لو حابب."
          value={form.address}
          onChangeText={(address) => onChange({ address })}
        />
        {zonePicker}
      </Panel>

      <ErrorText>{error}</ErrorText>
      <Button testID="register-submit" title="سجّل المحل" onPress={onSubmit} loading={busy} />
    </Screen>
  );
}
