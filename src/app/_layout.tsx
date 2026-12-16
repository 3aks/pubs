import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { registerServiceWorker } from '@/lib/pwa';
import { FriendsProvider } from '@/state/friends';
import { LocationProvider } from '@/state/location';
import { TrackerProvider } from '@/state/tracker';

SplashScreen.preventAutoHideAsync();

// Deep links to a pub or area open on top of the tabs, so Back always has somewhere to go.
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = Colors[scheme];

  useEffect(() => {
    SplashScreen.hideAsync();
    registerServiceWorker();
  }, []);

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, primary: c.brand, background: c.background, card: c.background, text: c.text, border: c.border },
      }}>
      <TrackerProvider>
        <FriendsProvider>
        <LocationProvider>
          <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerTintColor: c.brand }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Cardiff Pubs' }} />
            <Stack.Screen name="pub/[slug]" options={{ title: '' }} />
            <Stack.Screen name="area/[slug]" options={{ title: '' }} />
            <Stack.Screen name="friend" options={{ title: 'Add a friend' }} />
          </Stack>
        </LocationProvider>
        </FriendsProvider>
      </TrackerProvider>
    </ThemeProvider>
  );
}
