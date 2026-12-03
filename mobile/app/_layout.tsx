import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, MemberProvider, useAuth, useMember } from '../src/lib/session';
import { Button } from '../src/ui/kit';
import { color, space, type } from '../src/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 350, fade: true });

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <MemberProvider>
          <StatusBar style="dark" />
          <Gate />
        </MemberProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Gate() {
  const { session, restoring } = useAuth();
  const { profile, loading, loadFailed, refresh } = useMember();
  const booting = restoring || loading;

  useEffect(() => {
    if (!booting) void SplashScreen.hideAsync().catch(() => {});
  }, [booting]);

  // Keep the native splash on screen until we know where to send the member.
  if (booting) return null;

  if (session && loadFailed && !profile) {
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.md }}>
        <Text style={[type.h2, { color: color.ink }]}>Can’t reach WeFit</Text>
        <Text style={[type.body, { color: color.inkSoft, textAlign: 'center' }]}>
          Check your data or Wi-Fi, then try again.
        </Text>
        <Button label="Try again" icon="refresh" onPress={() => void refresh()} style={{ alignSelf: 'stretch', marginTop: space.md }} />
      </View>
    );
  }

  const signedIn = !!session;
  // Business accounts set up on the web may skip member onboarding.
  const ready = signedIn && (!!profile?.onboardingDone || (!!profile?.role && profile.role !== 'user'));

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg }, animation: 'slide_from_right' }}>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="coach" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="workout/[id]" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="web" />
        <Stack.Screen name="edit-profile" />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && !ready}>
        <Stack.Screen name="setup" options={{ animation: 'fade' }} />
      </Stack.Protected>

      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        <Stack.Screen name="auth/sign-in" />
        <Stack.Screen name="auth/sign-up" />
        <Stack.Screen name="auth/forgot" />
      </Stack.Protected>
    </Stack>
  );
}
