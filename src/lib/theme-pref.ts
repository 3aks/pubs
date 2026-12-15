/**
 * The person's light/dark choice: follow the system, or force light or dark.
 * Kept in localStorage so it applies on the very first paint after a reload.
 */
export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'cardiff-pubs-theme';
const listeners = new Set<() => void>();

export function getThemePref(): ThemePref {
  if (typeof localStorage === 'undefined') return 'system';
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

export function setThemePref(pref: ThemePref) {
  if (typeof localStorage === 'undefined') return;
  if (pref === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, pref);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = pref;
    document.documentElement.style.colorScheme = pref === 'system' ? 'light dark' : pref;
  }
  listeners.forEach((l) => l());
}

export function subscribeThemePref(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
