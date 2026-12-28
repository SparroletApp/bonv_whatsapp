import { Colors } from '@/constants/theme';

const PRIMARY = '#0b806b';
const INACTIVE = '#6b7280';

export function getTabStyles(isDark: boolean) {
  const colors = Colors[isDark ? 'dark' : 'light'];

  return {
    backgroundColor: colors.background,
    // Highlight behind the selected icon (Android)
    indicatorColor: isDark ? '#12392f' : '#d5ede8',
    // Selected tab color (iOS)
    tintColor: PRIMARY,
    iconColor: { default: INACTIVE, selected: PRIMARY },
    labelStyle: {
      default: { color: INACTIVE },
      selected: { color: PRIMARY },
    },
  };
}