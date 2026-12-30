import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { useAuthStore } from '../src/auth/store';
import { BUNDLED_FONTS, Colors } from '../src/components/theme';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '../src/lib/queryClient';
import { configureNotificationHandler } from '../src/lib/notificationsBridge';

// Must be called before the first notification can arrive (required by Expo for
// foreground remote push notifications to appear on the device).
configureNotificationHandler();

export default function RootLayout() {
  const restoreSession = useAuthStore(s => s.restoreSession);
  const [, fontError] = useFonts(BUNDLED_FONTS);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    if (fontError && __DEV__) {
      console.warn('[Fonts] Fallback to system fonts due to font load warning:', fontError);
    }
  }, [fontError]);

  return (
    <QueryClientProvider client={queryClient}><Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
      }}
    /></QueryClientProvider>
  );
}
