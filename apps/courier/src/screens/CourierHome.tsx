import { Body, Button, Panel, Plate, Screen, StatusNote, Title, ZoneSign, space } from '@mashaweer/mobile';
import { View } from 'react-native';
import type { MyCourier } from '../useMyCourier';

const STATUS = {
  pending: {
    tone: 'warning',
    title: 'طلبك بيتراجع',
    text: 'بياناتك وصلت للإدارة. هنراجعها ونكلمك قريب.',
    next: 'هنطلب منك صورة البطاقة ورخصة الموتوسيكل قبل التفعيل.',
  },
  approved: {
    tone: 'success',
    title: 'حسابك مفعّل',
    text: 'إنت جاهز تشتغل مع مشاوير.',
    next: 'شاشة الأوردرات جاية في التحديث الجاي: هتقدر تبقى متاح وتستلم مشاوير المحلات اللي حواليك.',
  },
  suspended: {
    tone: 'danger',
    title: 'حسابك موقوف',
    text: 'كلّم الإدارة عشان تعرف السبب وترجّع الحساب.',
    next: null,
  },
} as const;

type Props = { courier: MyCourier; onRefresh: () => void; onSignOut: () => void };

export function CourierHome({ courier, onRefresh, onSignOut }: Props) {
  const status = STATUS[courier.status];
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'للطيارين', action: { label: 'خروج', onPress: onSignOut } }}>
      <View style={{ gap: space[3] }}>
        <Title>أهلاً بيك</Title>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
          <Plate value={courier.plate_number} />
          {courier.zone ? <ZoneSign name={courier.zone.name} /> : null}
        </View>
      </View>

      <StatusNote testID="courier-status" tone={status.tone} title={status.title}>
        {status.text}
      </StatusNote>

      {status.next ? (
        <Panel title="الخطوة الجاية">
          <Body>{status.next}</Body>
        </Panel>
      ) : null}

      <Button variant="secondary" title="تحديث" onPress={onRefresh} />
    </Screen>
  );
}
