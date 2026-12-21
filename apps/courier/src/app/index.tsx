import { Button, Loading, Screen, StatusNote, signOut, useMyProfile } from '@mashaweer/mobile';
import { Redirect } from 'expo-router';
import { CourierHome } from '../screens/CourierHome';
import { useMyCourier } from '../useMyCourier';

export default function Home() {
  const { profile, loading: profileLoading } = useMyProfile();
  const { courier, loading, refresh } = useMyCourier();

  if (profileLoading || loading) return <Loading />;

  if (profile && profile.role !== 'courier') {
    return (
      <Screen sign={{ title: 'مشاوير', sub: 'للطيارين' }}>
        <StatusNote tone="danger" title="الرقم ده مسجّل كمحل">
          استخدم تطبيق مشاوير للمحلات، أو ادخل برقم تاني.
        </StatusNote>
        <Button title="خروج" onPress={signOut} />
      </Screen>
    );
  }

  if (!courier) return <Redirect href="/register" />;
  return <CourierHome courier={courier} onRefresh={refresh} onSignOut={signOut} />;
}
