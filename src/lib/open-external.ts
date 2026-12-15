import { openBrowserAsync } from 'expo-web-browser';

export function openExternal(url: string) {
  if (process.env.EXPO_OS === 'web') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    openBrowserAsync(url);
  }
}
