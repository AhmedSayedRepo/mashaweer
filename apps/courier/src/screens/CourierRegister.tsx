import { Body, Button, ErrorText, Field, Panel, Screen, Title, space } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { tr } from '@mashaweer/shared';

type Props = {
  name: string;
  onName: (v: string) => void;
  plate: string;
  onPlate: (v: string) => void;
  zonePicker: ReactNode;
  error: string;
  busy: boolean;
  onSubmit: () => void;
  /** Back to the sign-in page, without registering. */
  onBack: () => void;
};

export function CourierRegister({ name, onName, plate, onPlate, zonePicker, error, busy, onSubmit, onBack }: Props) {
  return (
    <Screen sign={{ title: tr('مشاوير'), sub: tr('للطيارين'), onBack }}>
      <View style={{ gap: space[2] }}>
        <Title>{tr('سجّل كطيار')}</Title>
        <Body muted>{tr('البيانات دي بتروح للإدارة تراجعها. بعد ما تسجّل هتصوّر البطاقة، والرخصة لو معاك.')}</Body>
      </View>
      <Panel title={tr('بياناتك')}>
        <Field testID="name-input" label={tr('اسمك بالكامل')} placeholder={tr('زي: محمود سيد')} value={name} onChangeText={onName} />
      </Panel>
      <Panel title={tr('الموتوسيكل والمنطقة')}>
        <Field
          testID="plate-input"
          label={tr('رقم الموتوسيكل')}
          placeholder={tr('زي: س ن ع 1234')}
          hint={tr('زي ما هو مكتوب على اللوحة.')}
          value={plate}
          onChangeText={onPlate}
        />
        {zonePicker}
      </Panel>
      <ErrorText>{error}</ErrorText>
      <Button testID="register-submit" title={tr('سجّل')} onPress={onSubmit} loading={busy} />
    </Screen>
  );
}
