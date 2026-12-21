import { Body, Button, Panel, Plate, Screen, StatusNote, Title, ZoneSign, space } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { MyCourier } from '../useMyCourier';

const STATUS = {
  pending: {
    tone: 'warning',
    title: 'طلبك بيتراجع',
    text: 'بياناتك وصلت للإدارة. هنراجعها ونكلمك قريب.',
    next: 'هنطلب منك صورة البطاقة ورخصة الموتوسيكل قبل التفعيل.',
  },
  suspended: {
    tone: 'danger',
    title: 'حسابك موقوف',
    text: 'كلّم الإدارة عشان تعرف السبب وترجّع الحساب.',
    next: null,
  },
} as const;

type Props = { courier: MyCourier; onRefresh: () => void; onSignOut: () => void; namePrompt?: ReactNode; work?: ReactNode };

export function CourierHome({ courier, onRefresh, onSignOut, namePrompt, work }: Props) {
  const name = courier.profile?.full_name?.trim();
  const status = courier.status === 'approved' ? null : STATUS[courier.status];
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'للطيارين', action: { label: 'خروج', onPress: onSignOut } }}>
      <View style={{ gap: space[3] }}>
        <Title>{name ? `أهلاً يا ${name.split(' ')[0]}` : 'أهلاً بيك'}</Title>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
          <Plate value={courier.plate_number} />
          {courier.zone ? <ZoneSign name={courier.zone.name} /> : null}
        </View>
      </View>

      {namePrompt}

      {status ? (
        <>
          <StatusNote testID="courier-status" tone={status.tone} title={status.title}>
            {status.text}
          </StatusNote>
          {status.next ? (
            <Panel title="الخطوة الجاية">
              <Body>{status.next}</Body>
            </Panel>
          ) : null}
          <Button variant="secondary" title="تحديث" onPress={onRefresh} />
        </>
      ) : (
        work
      )}
    </Screen>
  );
}
