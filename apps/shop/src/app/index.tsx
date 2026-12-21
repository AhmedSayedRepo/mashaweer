import { Button, Loading, Screen, StatusNote, signOut, useMyProfile } from '@mashaweer/mobile';
import { Redirect } from 'expo-router';
import { ShopHome } from '../screens/ShopHome';
import { useMyShop } from '../useMyShop';

export default function Home() {
  const { profile, loading: profileLoading } = useMyProfile();
  const { shop, subscription, loading, refresh } = useMyShop();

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
  return <ShopHome shop={shop} subscription={subscription} onRefresh={refresh} onSignOut={signOut} />;
}
