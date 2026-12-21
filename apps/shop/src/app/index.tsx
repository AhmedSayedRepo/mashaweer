import { Body, Button, Loading, Screen, StatusNote, callPhone, colors, font, fontSize, getSupabase, openDirections, signOut, space, useMyProfile } from '@mashaweer/mobile';
import { errorMessageAr } from '@mashaweer/shared';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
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
  const [error, setError] = useState('');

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

  const list = active ? (
    <View style={{ gap: space[3] }}>
      <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink }}>
        الأوردرات
      </Text>
      {error ? <StatusNote tone="danger" title={error} /> : null}
      {orders === null ? <Body muted>بنحمّل…</Body> : null}
      {orders?.length === 0 ? <Body muted>لسه مفيش أوردرات. أول ما تطلب طيار هيظهر هنا وتتابعه.</Body> : null}
      {orders?.map((o) => (
        <ShopOrderCard
          key={o.id}
          order={o}
          busy={busy === o.id}
          onCancel={() => cancel(o.id)}
          onCallCourier={() => o.courier_phone && callPhone(o.courier_phone)}
          onShowCourier={() => o.courier_lat != null && o.courier_lng != null && openDirections(o.courier_lat, o.courier_lng)}
        />
      ))}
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
      orders={list}
    />
  );
}
