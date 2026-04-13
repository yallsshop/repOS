const colors = {
  light: {
    text: '#0f1117',
    tint: '#C9A84C',

    background: '#F5F5F7',
    foreground: '#0f1117',

    card: '#FFFFFF',
    cardForeground: '#0f1117',

    primary: '#C9A84C',
    primaryForeground: '#FFFFFF',

    secondary: '#E8E8EA',
    secondaryForeground: '#1C1C1E',

    muted: '#E8E8EA',
    mutedForeground: '#6C6C70',

    accent: '#1C1C1E',
    accentForeground: '#FFFFFF',

    destructive: '#FF3B30',
    destructiveForeground: '#FFFFFF',

    border: '#D1D1D6',
    input: '#E8E8EA',

    success: '#34C759',
    warning: '#FF9500',
    info: '#007AFF',

    stageBadge: {
      new: '#007AFF',
      contacted: '#5856D6',
      qualified: '#FF9500',
      test_drive: '#FF6B00',
      negotiating: '#FF2D55',
      closed_won: '#34C759',
      closed_lost: '#8E8E93',
    },
  },

  dark: {
    text: '#F5F5F7',
    tint: '#D4B45A',

    background: '#0f1117',
    foreground: '#F5F5F7',

    card: '#1C1C1E',
    cardForeground: '#F5F5F7',

    primary: '#D4B45A',
    primaryForeground: '#0f1117',

    secondary: '#2C2C2E',
    secondaryForeground: '#F5F5F7',

    muted: '#2C2C2E',
    mutedForeground: '#8E8E93',

    accent: '#3A3A3C',
    accentForeground: '#F5F5F7',

    destructive: '#FF453A',
    destructiveForeground: '#FFFFFF',

    border: '#3A3A3C',
    input: '#2C2C2E',

    success: '#32D74B',
    warning: '#FF9F0A',
    info: '#0A84FF',

    stageBadge: {
      new: '#0A84FF',
      contacted: '#5E5CE6',
      qualified: '#FF9F0A',
      test_drive: '#FF6B00',
      negotiating: '#FF375F',
      closed_won: '#32D74B',
      closed_lost: '#636366',
    },
  },

  radius: 12,
};

export default colors;
export type ColorScheme = typeof colors.light;
