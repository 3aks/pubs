import { BASE_URL } from '@/lib/base';

/** Registers the offline service worker in production builds only. */
export function registerServiceWorker() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register(`${BASE_URL}/sw.js`, { scope: `${BASE_URL}/` }).catch(() => {
    // Offline support is a bonus; the app still works online without it.
  });
}

/** True when running as an installed home-screen app. */
export function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS() {
  // Capability-free check is impossible here: install steps differ only on iOS Safari.
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
