import {
  AuthProvider,
  Button,
  Loading,
  LogScreens,
  Screen,
  signOut,
  startAppLog,
  StatusNote,
  useAppFonts,
  useAuth,
  useMyProfile,
} from '@mashaweer/mobile';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { NetworkProvider } from '../lib/network';

startAppLog('admin_mobile');
export { AppErrorScreen as ErrorBoundary } from '@mashaweer/mobile';

function RootStack() {
  const { session, loading } = useAuth();
  const { profile, loading: profileLoading } = useMyProfile();
  if (loading || (session && profileLoading)) return <Loading />;

  // Only admin accounts get past sign-in; the server checks is_admin() on every call anyway.
  if (session && profile?.role !== 'admin') {
    return (
      <Screen sign={{ title: 'مشاوير', sub: 'الإدارة' }}>
        <StatusNote tone="danger" title="الحساب ده مش أدمن">
          التطبيق ده للإدارة بس. المحلات والطيارين ليهم تطبيقاتهم.
        </StatusNote>
        <Button title="خروج" onPress={signOut} />
      </Screen>
    );
  }

  const stack = (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="shop/[id]" />
        <Stack.Screen name="courier/[id]" />
        <Stack.Screen name="order/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
  return session ? <NetworkProvider>{stack}</NetworkProvider> : stack;
}

export default function RootLayout() {
  const fontsReady = useAppFonts();
  return (
    <AuthProvider>
      <LogScreens />
      <StatusBar style="light" />
      {fontsReady ? <RootStack /> : <Loading />}
    </AuthProvider>
  );
}
