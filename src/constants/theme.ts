import '@/global.css';

import { Platform } from 'react-native';

/** Warm "pub" palette: cream paper, oxblood brand, brass accent. Text pairs meet WCAG AA. */
export const Colors = {
  light: {
    text: '#1C1917',
    textSecondary: '#57534E',
    background: '#FBF7F1',
    backgroundElement: '#F1EAE0',
    backgroundSelected: '#E6DCCD',
    border: '#DDD2C2',
    brand: '#7C2D12',
    onBrand: '#FFFFFF',
    visited: '#166534',
    visitedSoft: '#DCFCE7',
    secret: '#6D28D9',
    track: '#E6DCCD',
  },
  dark: {
    text: '#F5F0E8',
    textSecondary: '#B8AFA3',
    background: '#141210',
    backgroundElement: '#211E1B',
    backgroundSelected: '#2E2A26',
    border: '#3A352F',
    brand: '#F0A36B',
    onBrand: '#1C1917',
    visited: '#4ADE80',
    visitedSoft: '#14361F',
    secret: '#C4B5FD',
    track: '#2E2A26',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;

export const Radius = { small: 8, medium: 14, large: 20, pill: 999 } as const;

/** Height of the web bottom tab bar, used to keep content clear of it. */
export const TabBarHeight = 64;
export const MaxContentWidth = 720;
