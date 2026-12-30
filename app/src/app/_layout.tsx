import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { DevStrip } from '@/components/DevStrip';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useIsDark, usePalette } from '@/theme/useTheme';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Routes />
      </AuthProvider>
    </QueryClientProvider>
  );
}

function Routes() {
  const auth = useAuth();
  const p = usePalette();
  const isDark = useIsDark();
  // Browser-drawn parts (scrollbars, the page behind the app) follow the app's theme, not just the device's.
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  }, [isDark]);
  if (auth.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={p.accent} />
      </View>
    );
  }
  const signedIn = auth.status === 'signedIn';
  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <DevStrip />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" options={{ title: 'cal' }} />
          <Stack.Screen name="day/[date]" options={{ title: 'Day · cal' }} />
          <Stack.Screen name="month" options={{ title: 'Month · cal' }} />
          <Stack.Screen name="list" options={{ title: 'List · cal' }} />
          <Stack.Screen name="event/new" options={{ title: 'New event · cal' }} />
          <Stack.Screen name="event/[id]/index" options={{ title: 'Event · cal' }} />
          <Stack.Screen name="event/[id]/edit" options={{ title: 'Edit event · cal' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings · cal' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ title: 'Log in · cal' }} />
        </Stack.Protected>
      </Stack>
    </View>
  );
}
