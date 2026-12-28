import { Body, Button, Columns, ErrorText, InfoRow, Menu, MenuRow, Panel, Screen, Title, VersionLine, ZoneSign, formatDate, space, useShell } from '@mashaweer/mobile';
import { SHOP_WEB_URL, SITE_URL, acceptsAr, subscriptionState, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import type { MyShop, MySubscription } from '../useMyShop';

type Props = {
  shop: MyShop;
  subscription: MySubscription | null;
  /** The owner's own: left out for an employee. */
  onSubscription?: () => void;
  onTeam?: () => void;
  onPayments?: () => void;
  onRelay?: () => void;
  /** With the plan with Relay. */
  onTransfers?: () => void;
  /** Only an employee can leave the shop. */
  onLeave?: () => void;
  error?: string;
  onSupport: () => void;
  onSignOut: () => void;
  today?: string;
};

export function ShopAccount({ shop, subscription, onSubscription, onTeam, onPayments, onRelay, onTransfers, onLeave, error, onSupport, onSignOut, today }: Props) {
  const [leaving, setLeaving] = useState(false);
  const [siteError, setSiteError] = useState('');
  const shell = useShell();
  const sub = subscriptionState(subscription?.ends_on ?? null, today);
  const subDetail =
    sub.kind === 'none' ? tr('مفيش اشتراك لسه') : sub.kind === 'expired' ? tr('خلص') : tr('ساري لحد {0}', formatDate(subscription!.ends_on));
  const who = (
    <View style={{ gap: space[2] }}>
      <Title>{shop.name}</Title>
      {shop.zone ? <ZoneSign name={shop.zone.name} /> : null}
    </View>
  );
  const links = (
    <Menu>
      {onSubscription ? (
        <MenuRow testID="open-subscription" icon="card-account-details-outline" title={tr('الاشتراك والدفعات')} detail={subDetail} onPress={onSubscription} />
      ) : null}
      {onTeam ? <MenuRow testID="open-team" icon="account-multiple-plus-outline" title={tr('الموظفين')} detail={tr('ضيف حد يطلب طيارين معاك')} onPress={onTeam} /> : null}
      {onPayments ? <MenuRow testID="open-payments" icon="cash-multiple" title={tr('طرق الدفع')} detail={acceptsAr(shop.accepts)} onPress={onPayments} /> : null}
      {onTransfers ? <MenuRow testID="open-transfers" icon="bank-transfer" title={tr('التحويلات')} detail={tr('اللي اتقبل واللي اترفض وسببه')} onPress={onTransfers} /> : null}
      {onRelay ? <MenuRow testID="open-relay" icon="link-variant" title={tr('ربط Relay')} detail={tr('تحويلات العملاء تتأكد لوحدها')} onPress={onRelay} /> : null}
      <MenuRow testID="open-support" icon="lifebuoy" title={tr('المساعدة والشكاوى')} detail={tr('اكتب للإدارة وشوف الرد')} onPress={onSupport} />
      <MenuRow
        testID="open-site"
        icon="web"
        title={tr('صفحة الموقع')}
        onPress={() => Linking.openURL(SITE_URL).then(() => setSiteError(''), () => setSiteError(tr('مقدرناش نفتح الصفحة.')))}
      />
      {/* The address is there to read, to type it on the shop's computer. */}
      {Platform.OS !== 'web' && SHOP_WEB_URL ? (
        <MenuRow
          testID="open-web"
          icon="monitor"
          title={tr('مشاوير على الكمبيوتر')}
          detail={SHOP_WEB_URL.replace('https://', '')}
          onPress={() => Linking.openURL(SHOP_WEB_URL).then(() => setSiteError(''), () => setSiteError(tr('مقدرناش نفتح الصفحة.')))}
        />
      ) : null}
    </Menu>
  );
  const about = (
    <Panel title={tr('بيانات المحل')}>
      <InfoRow label={tr('النشاط')}>{shop.category === 'other' ? tr('غير محدد') : shop.category}</InfoRow>
      <InfoRow label={tr('العنوان')}>{shop.address_text || '—'}</InfoRow>
    </Panel>
  );
  const end = (
    <>
      {leaving ? (
        <Panel title={tr('تسيب {0}؟', shop.name)}>
          <Body>{tr('مش هتشوف أوردرات المحل ولا عملاءه، ومش هترجع غير لما صاحب المحل يضيفك تاني.')}</Body>
          <Button testID="leave-confirm" variant="danger" title={tr('أيوه، سيب المحل')} onPress={() => onLeave?.()} />
          <Button variant="secondary" title={tr('لأ، خليني')} onPress={() => setLeaving(false)} />
        </Panel>
      ) : null}
      <ErrorText>{error || siteError}</ErrorText>

      <Menu>
        {onLeave ? <MenuRow testID="leave-shop" icon="store-remove-outline" title={tr('سيب المحل')} tone="danger" onPress={() => setLeaving(true)} /> : null}
        <MenuRow icon="logout" title={tr('خروج')} tone="danger" onPress={onSignOut} />
      </Menu>
      <VersionLine />
    </>
  );
  return (
    <Screen tabbed sign={{ title: tr('حسابي') }}>
      {shell ? (
        <Columns firstWidth={420} first={<>{who}{about}{end}</>} second={links} />
      ) : (
        <>
          {who}
          {links}
          {about}
          {end}
        </>
      )}
    </Screen>
  );
}
