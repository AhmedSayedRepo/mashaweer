import { AuthProvider, Loading, useAppFonts, useAuth } from '@mashaweer/mobile';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

function RootStack() {
  const { session, loading } = useAuth();
  if (loading) return <Loading />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="index" />
        <Stack.Screen name="register" />
        <Stack.Screen name="request" />
        <Stack.Screen name="track/[id]" />
        <Stack.Screen name="history" />
        <Stack.Screen name="subscription" />
        <Stack.Screen name="customers" />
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
      {/* Every screen hangs from the petrol sign bar, so the status bar text is white. */}
      <StatusBar style="light" />
      {fontsReady ? <RootStack /> : <Loading />}
    </AuthProvider>
  );
}
