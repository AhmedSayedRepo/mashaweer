import { Body, Button, Loading, Screen, Title, signOut, useMyProfile } from '@mashaweer/mobile';
import { Redirect } from 'expo-router';
import { useMyCourier } from '../useMyCourier';

const STATUS_TEXT = {
  pending: 'طلبك وصل للإدارة. هنراجع بياناتك ونكلمك قريب.',
  approved: 'حسابك مفعّل. شاشة الأوردرات جاية في المرحلة الجاية.',
  suspended: 'حسابك موقوف. كلّم الإدارة.',
} as const;

export default function Home() {
  const { profile, loading: profileLoading } = useMyProfile();
  const { courier, loading, refresh } = useMyCourier();

  if (profileLoading || loading) return <Loading />;

  if (profile && profile.role !== 'courier') {
    return (
      <Screen>
        <Title>الرقم ده مسجّل كمحل</Title>
        <Body>استخدم تطبيق مشاوير للمحلات، أو ادخل برقم تاني.</Body>
        <Button title="خروج" onPress={signOut} />
      </Screen>
    );
  }

  if (!courier) return <Redirect href="/register" />;

  return (
    <Screen>
      <Title>أهلا بيك في مشاوير</Title>
      <Body testID="courier-status">{STATUS_TEXT[courier.status]}</Body>
      <Body muted>رقم الموتوسيكل: {courier.plate_number}</Body>
      <Button variant="secondary" title="تحديث" onPress={refresh} />
      <Button variant="secondary" title="خروج" onPress={signOut} />
    </Screen>
  );
}
