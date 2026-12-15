import { useSyncExternalStore } from 'react';
import { useColorScheme as useSystemScheme } from 'react-native';

import { getThemePref, subscribeThemePref, type ThemePref } from '@/lib/theme-pref';

export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribeThemePref, getThemePref, () => 'system');
}

export function useColorScheme() {
  const system = useSystemScheme();
  const pref = useThemePref();
  return pref === 'system' ? system : pref;
}
