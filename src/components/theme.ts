/**
 * Grid V101 Design System & Legacy Compatibility Tokens.
 * Exact V5 / Proposal Builder palette, bundled Inter / Cormorant Garamond / JetBrains Mono
 * typography, radii, and Indian numbering formatters.
 */

export const Colors = {
  // Forest & Surface Palette (V101 Mobile V5)
  primary: '#0F4A3A',
  primaryDark: '#0A3328',
  primarySoft: '#E8F3ED',
  primaryLegacy: '#1B5E3F',

  background: '#FFFFFF',
  cream: '#F2F5F3',
  creamWarm: '#FBF7EC',
  paperWarm: '#FAF5EA',
  surface: '#FFFFFF',
  soft: '#E7EEE9',

  border: '#D9E2DC',
  borderStrong: '#C9D4CD',
  borderSoft: '#C7D8CA',
  borderWarm: '#EBE2CD',

  text: '#14201B',
  textInk: '#1F2421',
  textMuted: '#66756D',
  textLight: '#9AA7A0',

  // Semantic Accents
  error: '#E30F3B',
  terracotta: '#E30F3B',
  terracottaSoft: '#FBE7E9',
  red: '#C4122F',
  redSoft: '#FBE3E6',

  gold: '#D6A63A',
  goldSoft: '#FBF2D6',
  goldPb: '#C9A14A',
  amber: '#8A6414',

  blue: '#2A5D8F',
  blueSoft: '#E3ECF6',

  green: '#2E7D4F',
  greenSoft: '#E2F1E8',

  violet: '#6B4C9A',
  violetSoft: '#EEE7F6',

  tabBar: '#FFFFFF',
  tabBarBorder: '#E7EAE9',
  headerBackground: '#FFFFFF',
} as const;

export const FontSize = {
  xxs: 9.5,
  xs: 11,
  sm: 13,
  md: 15,
  base: 14,
  lg: 17,
  xl: 20,
  xxl: 24,
  hero: 28,
} as const;

export const Radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
  full: 999,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const FontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extraBold: 'Inter_800ExtraBold',
  serifItalic: 'CormorantGaramond_600Italic',
  serifSemibold: 'CormorantGaramond_600SemiBold',
  serifBold: 'CormorantGaramond_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
} as const;

export const BUNDLED_FONTS = {
  Inter_800ExtraBold: require('../design/assets/Inter800.ttf'),
  CormorantGaramond_600Italic: require('../design/assets/Display600Italic.ttf'),
  Inter_400Regular: require('../../assets/fonts/Inter-400.ttf'),
  Inter_500Medium: require('../../assets/fonts/Inter-500.ttf'),
  Inter_600SemiBold: require('../../assets/fonts/Inter-600.ttf'),
  Inter_700Bold: require('../../assets/fonts/Inter-700.ttf'),
  CormorantGaramond_600SemiBold: require('../../assets/fonts/CormorantGaramond-600.ttf'),
  CormorantGaramond_700Bold: require('../../assets/fonts/CormorantGaramond-700.ttf'),
  JetBrainsMono_400Regular: require('../../assets/fonts/JetBrainsMono-400.ttf'),
  JetBrainsMono_500Medium: require('../../assets/fonts/JetBrainsMono-500.ttf'),
} as const;

export const V101Images = {
  headerLogo: require('../design/assets/1126ac34e838.png'),
  customerLogo: require('../design/assets/3821198d0c96.png'),
  ceLogo: require('../../assets/images/ce-logo.png'),
  brandLogo: require('../../assets/images/brand-logo.png'),
  brandMark: require('../../assets/images/brand-mark.png'),
  hpclLogo: require('../../assets/images/hpcl-logo.png'),
  knrLogo: require('../../assets/images/example-knr-logo.png'),
  siteTelanganaFoods: require('../../assets/images/site-telangana-foods.jpg'),
  siteUnibic: require('../../assets/images/site-unibic.jpg'),
  siteMarino: require('../../assets/images/site-marino.jpg'),
  siteTripura: require('../../assets/images/site-tripura.jpg'),
} as const;

// ─── Indian Formatting Helpers ────────────────────────────────────────────────

export function inr(n: number | null | undefined, digits = 0): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatRupees(n: number | null | undefined, digits = 0): string {
  const num = Number(n ?? 0);
  const sign = num < 0 ? '−' : '';
  return `${sign}₹${inr(Math.abs(num), digits)}`;
}

export function formatLakhCrore(n: number | null | undefined): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return '—';
  const abs = Math.abs(num);
  const sign = num < 0 ? '−' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  return `${sign}₹${inr(abs)}`;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDMY(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const s = String(isoDate).slice(0, 10);
  const parts = s.split('-');
  if (parts.length !== 3) return s;
  const [y, m, d] = parts;
  const mi = Math.max(0, Math.min(11, Number(m) - 1));
  return `${d.padStart(2, '0')}-${MONTHS_SHORT[mi]}-${y}`;
}

export function formatDM(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const s = String(isoDate).slice(0, 10);
  const parts = s.split('-');
  if (parts.length !== 3) return s;
  const mi = Math.max(0, Math.min(11, Number(parts[1]) - 1));
  return `${Number(parts[2])} ${MONTHS_SHORT[mi]}`;
}

export function formatTime12(hm: string | null | undefined): string {
  if (!hm) return '';
  const [hStr, mStr] = hm.split(':');
  const h = Number(hStr);
  const m = Number(mStr || 0);
  if (!Number.isFinite(h)) return hm;
  const suf = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suf}`;
}
