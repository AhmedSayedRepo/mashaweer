import { ErrorText, Menu, MenuRow, Plate, Screen, StatusNote, Title, VersionLine, ZoneSign, space } from '@mashaweer/mobile';
import { type ReactNode, useState } from 'react';
import { Linking, View } from 'react-native';
import type { MyCourier } from '../useMyCourier';
import { SITE_URL, tr } from '@mashaweer/shared';

const STATUS = {
  pending: {
    tone: 'warning',
    title: tr('طلبك بيتراجع'),
    text: tr('بياناتك وصلت للإدارة. صوّر البطاقة تحت (والرخصة لو معاك)، وهنراجعها ونكلمك قريب.'),
  },
  suspended: {
    tone: 'danger',
    title: tr('حسابك موقوف'),
    text: tr('كلّم الإدارة عشان تعرف السبب وترجّع الحساب.'),
  },
} as const;

type Props = {
  courier: MyCourier;
  onRefresh: () => unknown;
  onSignOut: () => void;
  onSupport: () => void;
  onTerms: () => void;
  namePrompt?: ReactNode;
  work?: ReactNode;
  docs?: ReactNode;
};

export function CourierHome({ courier, onRefresh, onSignOut, onSupport, onTerms, namePrompt, work, docs }: Props) {
  const [siteError, setSiteError] = useState('');
  const name = courier.profile?.full_name?.trim();
  const status = courier.status === 'approved' ? null : STATUS[courier.status];
  return (
    <Screen sign={{ title: tr('مشاوير'), sub: tr('للطيارين'), action: { label: tr('خروج'), onPress: onSignOut } }} onRefresh={onRefresh}>
      <View style={{ gap: space[3] }}>
        <Title>{name ? tr('أهلاً يا {0}', name.split(' ')[0]) : tr('أهلاً بيك')}</Title>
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
        <MenuRow testID="open-terms" icon="file-document-outline" title={tr('الشروط والأحكام')} onPress={onTerms} />
        <MenuRow testID="open-support" icon="lifebuoy" title={tr('المساعدة والشكاوى')} detail={tr('اكتب للإدارة وشوف الرد')} onPress={onSupport} />
        <MenuRow
          testID="open-site"
          icon="web"
          title={tr('صفحة الموقع')}
          onPress={() => Linking.openURL(SITE_URL).then(() => setSiteError(''), () => setSiteError(tr('مقدرناش نفتح الصفحة.')))}
        />
      </Menu>
      <ErrorText>{siteError}</ErrorText>
      <VersionLine />
    </Screen>
  );
}
