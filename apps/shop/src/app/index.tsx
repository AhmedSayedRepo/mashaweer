import { Body, Button, Loading, Screen, StatusNote, callPhone, colors, font, fontSize, getSupabase, registerForPush, signOut, space, useMyProfile } from '@mashaweer/mobile';
import { errorMessageAr, isActiveOrder, trackMessageAr, whatsAppLink } from '@mashaweer/shared';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useShopOrders } from '../lib/orders';
import { ShopHome } from '../screens/ShopHome';
import { ShopOrderCard } from '../screens/ShopOrderCard';
import { useMyShop } from '../useMyShop';

export default function Home() {
  const { profile, loading: profileLoading } = useMyProfile();
  const { shop, subscription, loading, refresh } = useMyShop();
  const active = shop?.status === 'active';
  const { items: orders, reload } = useShopOrders(!!active);
  const [busy, setBusy] = useState<string | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Courier accepted / picked up / delivered alerts. Works in the APK, not in Expo Go.
  useEffect(() => {
    if (active) registerForPush();
  }, [active]);

  if (profileLoading || loading) return <Loading />;

  if (profile && profile.role !== 'shop') {
    return (
      <Screen sign={{ title: 'مشاوير', sub: 'للمحلات' }}>
        <StatusNote tone="danger" title="الرقم ده مسجّل كطيار">
          استخدم تطبيق مشاوير للطيارين، أو ادخل برقم تاني.
        </StatusNote>
        <Button title="خروج" onPress={signOut} />
      </Screen>
    );
  }

  if (!shop) return <Redirect href="/register" />;

  async function cancel(id: string) {
    setBusy(id);
    setError('');
    const { error: err } = await getSupabase().rpc('cancel_order', { p_order: id });
    setBusy(null);
    if (err) setError(errorMessageAr(err));
    reload();
  }

  const current = orders?.filter((o) => isActiveOrder(o.status)) ?? null;
  async function share(id: string) {
    setSharing(id);
    setError('');
    const { data, error: err } = await getSupabase().rpc('shop_order_share', { p_order: id });
    setSharing(null);
    const row = data?.[0];
    if (err || !row?.customer_phone) return setError(err ? errorMessageAr(err) : 'مفيش رقم للعميل في الأوردر ده.');
    Linking.openURL(whatsAppLink(row.customer_phone, trackMessageAr(row))).catch(() => setError('واتساب مش متسطّب على الموبايل ده.'));
  }

  const list = active ? (
    <View style={{ gap: space[3] }}>
      <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink }}>
        الأوردرات الشغالة
      </Text>
      {error ? <StatusNote tone="danger" title={error} /> : null}
      {current === null ? <Body muted>بنحمّل…</Body> : null}
      {current?.length === 0 ? <Body muted>مفيش أوردرات شغالة دلوقتي. أول ما تطلب طيار هيظهر هنا وتتابعه.</Body> : null}
      {current?.map((o) => (
        <ShopOrderCard
          key={o.id}
          order={o}
          busy={busy === o.id}
          onCancel={() => cancel(o.id)}
          onCallCourier={() => o.courier_phone && callPhone(o.courier_phone)}
          onTrack={() => router.push({ pathname: '/track/[id]', params: { id: o.id } })}
          onShare={() => share(o.id)}
          sharing={sharing === o.id}
        />
      ))}
      <View style={{ flexDirection: 'row', gap: space[2] }}>
        <View style={{ flex: 1 }}>
          <Button testID="open-history" variant="secondary" title="سجل الأوردرات" onPress={() => router.push('/history')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button testID="open-customers" variant="secondary" title="العملاء" onPress={() => router.push('/customers')} />
        </View>
      </View>
    </View>
  ) : null;

  return (
    <ShopHome
      shop={shop}
      subscription={subscription}
      onRefresh={() => {
        refresh();
        reload();
      }}
      onSignOut={signOut}
      onRequest={() => router.push('/request')}
      onSubscription={() => router.push('/subscription')}
      orders={list}
    />
  );
}
