// Registers the background location task before anything can fire it.
import { stopTracking } from '../lib/tracking';
import { colors, AuthProvider, AutoLogout, ExitGuard, Loading, LogScreens, startAppLog, UpdateBar, useAppFonts, useAuth, getSupabase } from '@mashaweer/mobile';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { orderAlert } from '../../modules/order-alert';
import { courierWorking } from '../lib/working';

startAppLog('courier');
export { AppErrorScreen as ErrorBoundary } from '@mashaweer/mobile';

function RootStack() {
  const { session, loading } = useAuth();
  const signedOut = !loading && !session;
  // Signed out, nothing rings and nothing shows over the lock screen.
  useEffect(() => {
    if (!signedOut) return;
    orderAlert?.setEnabled(false);
    orderAlert?.hideOverLockScreen();
  }, [signedOut]);
  // The location is for the account that was on shift, however its session ended.
  useEffect(() => {
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') void stopTracking();
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (loading) return <Loading />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="index" />
        <Stack.Screen name="register" />
        <Stack.Screen name="support" />
        <Stack.Screen name="pay" />
        <Stack.Screen name="terms" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const fontsReady = useAppFonts();
  return (
    <AuthProvider>
      <LogScreens />
      {/* Every screen hangs from the petrol sign bar, so the status bar text is white. */}
      <StatusBar style="light" />
      <UpdateBar>{fontsReady ? (
        <>
          <AutoLogout who="courier" busy={courierWorking}>
            <RootStack />
          </AutoLogout>
          <ExitGuard />
        </>
      ) : <Loading />}</UpdateBar>
    </AuthProvider>
  );
}
