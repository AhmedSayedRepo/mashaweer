import {
  AuthProvider,
  AutoLogout,
  ExitGuard,
  Button,
  Loading,
  LogScreens,
  Screen,
  signOut,
  startAppLog,
  StatusNote,
  UpdateBar,
  useAppFonts,
  getSupabase,
  useAuth,
  useLoad,
  useMyProfile,
  colors,
} from '@mashaweer/mobile';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { NetworkProvider } from '../lib/network';
import { CodeScreen } from '../screens/CodeScreen';
import { lockInsteadOfLogout } from '../lib/biometric';
import { BiometricLock } from '../ui/BiometricLock';
import { tr } from '@mashaweer/shared';

startAppLog('admin_mobile');
export { AppErrorScreen as ErrorBoundary } from '@mashaweer/mobile';

/** False while the account still owes the code of two-step sign-in. */
async function loadAllowed() {
  const { data } = await getSupabase().rpc('is_admin');
  return data;
}

function RootStack() {
  const { session, loading } = useAuth();
  const { profile, loading: profileLoading } = useMyProfile();
  const { data: allowed, loading: allowedLoading, refresh } = useLoad(loadAllowed);
  if (loading || (session && (profileLoading || allowedLoading))) return <Loading />;

  // Only admin accounts get past sign-in; the server checks is_admin() on every call anyway.
  if (session && profile?.role !== 'admin') {
    return (
      <Screen sign={{ title: tr('مشاوير'), sub: tr('الإدارة') }}>
        <StatusNote tone="danger" title={tr('الحساب ده مش أدمن')}>{tr('التطبيق ده للإدارة بس. المحلات والطيارين ليهم تطبيقاتهم.')}</StatusNote>
        <Button title={tr('خروج')} onPress={signOut} />
      </Screen>
    );
  }

  // Null means the question got no answer (no network): the screens show that themselves.
  if (session && allowed === false) return <CodeScreen onDone={refresh} />;

  const stack = (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="shop/[id]" />
        <Stack.Screen name="courier/[id]" />
        <Stack.Screen name="order/[id]" />
        <Stack.Screen name="support" />
        <Stack.Screen name="logs/index" />
        <Stack.Screen name="logs/problem/[fingerprint]" />
        <Stack.Screen name="logs/session/[id]" />
        <Stack.Screen name="security" />
        <Stack.Screen name="admins" />
        <Stack.Screen name="settings/index" />
        <Stack.Screen name="settings/zone/[id]" />
        <Stack.Screen name="payments" />
        <Stack.Screen name="weekly" />
        <Stack.Screen name="transfers" />
        <Stack.Screen name="shop-fees" />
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
      <UpdateBar>{fontsReady ? (
        <>
          <AutoLogout who="admin" instead={lockInsteadOfLogout}>
            <BiometricLock>
              <RootStack />
            </BiometricLock>
          </AutoLogout>
          <ExitGuard />
        </>
      ) : <Loading />}</UpdateBar>
    </AuthProvider>
  );
}
