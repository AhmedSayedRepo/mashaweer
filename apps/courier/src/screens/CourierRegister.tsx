import { Body, Button, ErrorText, Field, Panel, Screen, Title, space } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import { View } from 'react-native';

type Props = {
  plate: string;
  onPlate: (v: string) => void;
  zonePicker: ReactNode;
  error: string;
  busy: boolean;
  onSubmit: () => void;
};

export function CourierRegister({ plate, onPlate, zonePicker, error, busy, onSubmit }: Props) {
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'للطيارين' }}>
      <View style={{ gap: space[2] }}>
        <Title>سجّل كطيار</Title>
        <Body muted>البيانات دي بتروح للإدارة تراجعها. صور البطاقة والرخصة هنطلبها في الخطوة الجاية.</Body>
      </View>
      <Panel title="الموتوسيكل والمنطقة">
        <Field
          testID="plate-input"
          label="رقم الموتوسيكل"
          placeholder="زي: س ن ع 1234"
          hint="زي ما هو مكتوب على اللوحة."
          value={plate}
          onChangeText={onPlate}
        />
        {zonePicker}
      </Panel>
      <ErrorText>{error}</ErrorText>
      <Button testID="register-submit" title="سجّل" onPress={onSubmit} loading={busy} />
    </Screen>
  );
}
