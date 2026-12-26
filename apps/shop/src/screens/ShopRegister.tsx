import { Body, Button, ErrorText, Field, Panel, Screen, StatusNote, Title, space } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { tr } from '@mashaweer/shared';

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
    <Screen sign={{ title: tr('مشاوير'), sub: tr('للمحلات'), onBack }}>
      {invites.map((i) => (
        <Panel key={i.id} title={tr('بتشتغل في {0}؟', i.shop_name)}>
          <Body muted>{tr('صاحب المحل ضاف رقمك. لو وافقت هتطلب طيارين وتتابع أوردرات المحل من هنا.')}</Body>
          <Button testID="join-shop" title={tr('أيوه، ادخل المحل')} onPress={() => onJoin(i.id)} loading={busy} />
        </Panel>
      ))}
      <View style={{ gap: space[2] }}>
        <Title>{tr('سجّل محلك')}</Title>
        <Body muted>{tr('بعد التسجيل الإدارة هتكلمك تتفقوا على الاشتراك وتفعّل الحساب.')}</Body>
      </View>

      <Panel title={tr('بيانات المحل')}>
        <Field testID="shop-name" label={tr('اسم المحل')} value={form.name} onChangeText={(name) => onChange({ name })} />
        <Field
          testID="shop-category"
          label={tr('نوع النشاط')}
          placeholder={tr('صيدلية، مطعم...')}
          value={form.category}
          onChangeText={(category) => onChange({ category })}
        />
        <Field
          testID="shop-phone"
          label={tr('تليفون المحل (اختياري)')}
          hint={tr('لو مختلف عن رقم موبايلك.')}
          keyboardType="phone-pad"
          ltr
          value={form.phone}
          onChangeText={(phone) => onChange({ phone })}
        />
      </Panel>

      <Panel title={tr('مكان المحل')}>
        {located ? (
          <StatusNote tone="success" title={tr('اتحدد مكان المحل')}>{tr('لو اتحركت من المحل، حدده تاني وإنت جوه.')}</StatusNote>
        ) : (
          <Body muted>{tr('الطيار هيوصل للمكان ده، فحدده وإنت جوه المحل.')}</Body>
        )}
        <Button
          testID="use-location"
          variant="secondary"
          title={located ? tr('حدد المكان تاني') : tr('حدد مكان المحل من موبايلي')}
          onPress={onLocate}
          loading={locating}
        />
        <Field
          testID="shop-address"
          label={tr('العنوان (اختياري)')}
          placeholder={tr('الشارع، علامة مميزة')}
          hint={tr('لما تحدد المكان بنكتب أقرب مكان معروف. زوّد عليه لو حابب.')}
          value={form.address}
          onChangeText={(address) => onChange({ address })}
        />
        {zonePicker}
      </Panel>

      <ErrorText>{error}</ErrorText>
      <Button testID="register-submit" title={tr('سجّل المحل')} onPress={onSubmit} loading={busy} />
    </Screen>
  );
}
