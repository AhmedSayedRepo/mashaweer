import { Body, Button, ErrorText, Field, Icon, Panel, Screen, Title, colors, logged, space } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { tr } from '@mashaweer/shared';
import { TermsList } from './TermsList';

type Props = {
  name: string;
  onName: (v: string) => void;
  plate: string;
  onPlate: (v: string) => void;
  zonePicker: ReactNode;
  /** The terms to agree to; null when they couldn't be read. */
  terms: { cut: number; minutes: number } | null;
  agreed: boolean;
  onAgree: (v: boolean) => void;
  error: string;
  busy: boolean;
  onSubmit: () => void;
  /** Back to the sign-in page, without registering. */
  onBack: () => void;
};

export function CourierRegister({ name, onName, plate, onPlate, zonePicker, terms, agreed, onAgree, error, busy, onSubmit, onBack }: Props) {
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
      {terms ? (
        <Panel title={tr('الشروط والأحكام')}>
          <TermsList cut={terms.cut} minutes={terms.minutes} />
          <Pressable
            testID="agree-terms"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed }}
            onPress={logged(tr('موافق على الشروط'), () => onAgree(!agreed))}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 44 }}
          >
            <Icon name={agreed ? 'checkbox-marked' : 'checkbox-blank-outline'} size={24} color={colors.accent} />
            <Body>{tr('قريت الشروط وموافق عليها')}</Body>
          </Pressable>
        </Panel>
      ) : null}
      <ErrorText>{error}</ErrorText>
      <Button testID="register-submit" title={tr('سجّل')} onPress={onSubmit} loading={busy} />
    </Screen>
  );
}
