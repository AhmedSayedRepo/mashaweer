import { Body, Button, Loading, Screen, Title, signOut, useMyProfile } from '@mashaweer/mobile';
import { subscriptionState } from '@mashaweer/shared';
import { Redirect } from 'expo-router';
import { useMyShop } from '../useMyShop';

const STATUS_TEXT = {
  pending: 'طلب تسجيل المحل وصل للإدارة. هنكلمك نتفق على الاشتراك ونفعّل الحساب.',
  active: 'المحل مفعّل. شاشة طلب الطيار جاية في المرحلة الجاية.',
  suspended: 'حساب المحل موقوف. كلّم الإدارة.',
} as const;

export default function Home() {
  const { profile, loading: profileLoading } = useMyProfile();
  const { shop, subscription, loading, refresh } = useMyShop();

  if (profileLoading || loading) return <Loading />;

  if (profile && profile.role !== 'shop') {
    return (
      <Screen>
        <Title>الرقم ده مسجّل كطيار</Title>
        <Body>استخدم تطبيق مشاوير للطيارين، أو ادخل برقم تاني.</Body>
        <Button title="خروج" onPress={signOut} />
      </Screen>
    );
  }

  if (!shop) return <Redirect href="/register" />;
  const sub = subscriptionState(subscription?.ends_on ?? null);

  return (
    <Screen>
      <Title>{shop.name}</Title>
      <Body testID="shop-status">{STATUS_TEXT[shop.status]}</Body>
      <Body testID="subscription-status" muted>
        {sub.kind === 'none' && 'مفيش اشتراك لسه.'}
        {sub.kind === 'active' && `الاشتراك ساري لحد ${subscription?.ends_on}.`}
        {sub.kind === 'ending_soon' && `الاشتراك هيخلص بعد ${sub.daysLeft} يوم (${subscription?.ends_on}).`}
        {sub.kind === 'expired' && 'الاشتراك خلص. كلّم الإدارة عشان تجدّده.'}
      </Body>
      <Button variant="secondary" title="تحديث" onPress={refresh} />
      <Button variant="secondary" title="خروج" onPress={signOut} />
    </Screen>
  );
}
