import { LookChoice, Menu, MenuRow, Plate, Screen, StatusNote, Title, VersionLine, ZoneSign, space } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { MyCourier } from '../useMyCourier';

const STATUS = {
  pending: {
    tone: 'warning',
    title: 'طلبك بيتراجع',
    text: 'بياناتك وصلت للإدارة. صوّر البطاقة والرخصة تحت، وهنراجعها ونكلمك قريب.',
  },
  suspended: {
    tone: 'danger',
    title: 'حسابك موقوف',
    text: 'كلّم الإدارة عشان تعرف السبب وترجّع الحساب.',
  },
} as const;

type Props = {
  courier: MyCourier;
  onRefresh: () => unknown;
  onSignOut: () => void;
  onSupport: () => void;
  namePrompt?: ReactNode;
  work?: ReactNode;
  docs?: ReactNode;
};

export function CourierHome({ courier, onRefresh, onSignOut, onSupport, namePrompt, work, docs }: Props) {
  const name = courier.profile?.full_name?.trim();
  const status = courier.status === 'approved' ? null : STATUS[courier.status];
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'للطيارين', action: { label: 'خروج', onPress: onSignOut } }} onRefresh={onRefresh}>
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
          {courier.status === 'pending' ? docs : null}
        </>
      ) : (
        work
      )}
      <Menu>
        <MenuRow testID="open-support" icon="lifebuoy" title="المساعدة والشكاوى" detail="اكتب للإدارة وشوف الرد" onPress={onSupport} />
      </Menu>
      <LookChoice />
      <VersionLine />
    </Screen>
  );
}
