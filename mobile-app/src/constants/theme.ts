import '@/global.css';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#043c35',
    background: '#ffffff',
    backgroundElement: '#F0F5F3',
    backgroundSelected: '#DCEAE6',
    textSecondary: '#52716B',

    primary: '#043c35',
    secondary: '#ffffff',
    border: '#DCEAE6',
    icon: '#043c35',
  },

  dark: {
    text: '#ffffff',
    background: '#043c35',
    backgroundElement: '#064E45',
    backgroundSelected: '#0B5A50',
    textSecondary: '#C1D5D0',

    primary: '#ffffff',
    secondary: '#043c35',
    border: '#27665D',
    icon: '#ffffff',
  },
} as const;

export type ThemeColor =
  keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({
  ios: 50,
  android: 80,
}) ?? 0;

export const MaxContentWidth = 800;