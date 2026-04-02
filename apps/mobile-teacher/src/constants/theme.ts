// ── EduConnect Pro – Teacher App Design Tokens ────────────────────────────────

export const COLORS = {
  primary:    '#1D4ED8',   // Indigo-700 – brand colour
  secondary:  '#10B981',   // Emerald-500 – success / present
  warning:    '#F59E0B',   // Amber-500  – late / warnings
  danger:     '#EF4444',   // Red-500    – absent / errors
  accent:     '#F59E0B',   // Amber-500  – alias for warning
  background: '#F3F4F6',   // Gray-100   – screen background
  card:       '#FFFFFF',   // White      – card / surface
  border:     '#E5E7EB',   // Gray-200   – dividers
  text: {
    primary:   '#111827',  // Gray-900
    secondary: '#6B7280',  // Gray-500
    muted:     '#9CA3AF',  // Gray-400
  },
};

// Base API URL (override via env in production)
export const API_URL = process.env['EXPO_PUBLIC_API_URL'] ?? 'http://localhost:4000/api/v1';
export const WS_URL  = API_URL.replace(/\/api\/v1$/, '').replace(/^http/, 'ws');

export const FONTS = {
  sizes: {
    xs:  12,
    sm:  14,
    md:  16,
    lg:  18,
    xl:  20,
    xxl: 24,
  },
};

export const SPACING = {
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  20,
  xxl: 32,
};

export const RADIUS = {
  sm:   6,
  md:   10,
  lg:   16,
  full: 9999,
};

export const SHADOW = {
  shadowColor:   '#000',
  shadowOffset:  { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius:  4,
  elevation:     3,
};
