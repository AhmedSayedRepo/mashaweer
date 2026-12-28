import { colors, AuthProvider, AutoLogout, ExitGuard, Loading, LogScreens, startAppLog, UpdateBar, useAppFonts, useAuth } from '@mashaweer/mobile';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { shopWorking } from '../lib/working';
import { WebShell } from '../web/WebShell';

startAppLog('shop');
export { AppErrorScreen as ErrorBoundary } from '@mashaweer/mobile';

function RootStack() {
  const { session, loading } = useAuth();
  if (loading) return <Loading />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="register" />
        <Stack.Screen name="request" />
        <Stack.Screen name="track/[id]" />
        <Stack.Screen name="subscription" />
        <Stack.Screen name="support" />
        <Stack.Screen name="team" />
        <Stack.Screen name="cash" />
        <Stack.Screen name="relay" />
        <Stack.Screen name="payments" />
        <Stack.Screen name="renew" />
        <Stack.Screen name="transfers" />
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
          <AutoLogout who="shop" busy={shopWorking}>
            <WebShell>
              <RootStack />
            </WebShell>
          </AutoLogout>
          <ExitGuard />
        </>
      ) : <Loading />}</UpdateBar>
    </AuthProvider>
  );
}
