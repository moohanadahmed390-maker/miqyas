export type ThemeId =
  | 'classic'
  | 'cobalt_emerald'
  | 'teal_coral'
  | 'midnight_gold'
  | 'royal_indigo';

export const DEFAULT_THEME_ID: ThemeId = 'classic';

export interface ThemePreset {
  id: ThemeId;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  isDark: boolean;
  /** Preview swatch palette for the Designer theme picker */
  preview: {
    canvas: string;
    header: string;
    surface: string;
    primary: string;
    secondary: string;
    accent: string;
    text: string;
    border: string;
  };
  /** Recharts colors for AnalyticsDashboard */
  chart: {
    grid: string;
    tick: string;
    tickMuted: string;
    tooltipBg: string;
    tooltipBorder: string;
    tooltipText: string;
    primary: string;
    success: string;
    warning: string;
    danger: string;
  };
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'classic',
    nameAr: 'الكلاسيكي الأكاديمي',
    nameEn: 'Classic Academic',
    descAr: 'كحلي هادئ على خلفية بيضاء مريحة للعين مع تباين أكاديمي كلاسيكي.',
    descEn: 'Calm academic navy on a crisp light canvas with classic contrast.',
    isDark: false,
    preview: {
      canvas: '#F6F7FA',
      header: '#FFFFFF',
      surface: '#FFFFFF',
      primary: '#1E3A5F',
      secondary: '#059669',
      accent: '#B45309',
      text: '#0F172A',
      border: '#E2E6EE',
    },
    chart: {
      grid: '#E2E6EE',
      tick: '#0F172A',
      tickMuted: '#64748B',
      tooltipBg: '#FFFFFF',
      tooltipBorder: '#E2E6EE',
      tooltipText: '#0F172A',
      primary: '#1E3A5F',
      success: '#059669',
      warning: '#D97706',
      danger: '#B91C1C',
    },
  },
  {
    id: 'cobalt_emerald',
    nameAr: 'الأزرق الملكي والزمردي',
    nameEn: 'Royal Cobalt & Emerald',
    descAr: 'شريط علوي أزرق حيوي مع لمسات ورسوم بيانية زمردية على خلفية باردة.',
    descEn: 'Vibrant cobalt top bar with emerald progress indicators on a crisp canvas.',
    isDark: false,
    preview: {
      canvas: '#F1F6FF',
      header: '#1D4ED8',
      surface: '#FFFFFF',
      primary: '#1D4ED8',
      secondary: '#059669',
      accent: '#D97706',
      text: '#0F172A',
      border: '#D6E2F5',
    },
    chart: {
      grid: '#D6E2F5',
      tick: '#0F172A',
      tickMuted: '#475569',
      tooltipBg: '#FFFFFF',
      tooltipBorder: '#D6E2F5',
      tooltipText: '#0F172A',
      primary: '#1D4ED8',
      success: '#059669',
      warning: '#D97706',
      danger: '#DC2626',
    },
  },
  {
    id: 'teal_coral',
    nameAr: 'الفيروزي والمرجاني الدافئ',
    nameEn: 'Teal & Warm Coral',
    descAr: 'شريط علوي فيروزي عصري مع أزرار مرجانية دافئة تمنح المنصة حيوية مميزة.',
    descEn: 'Modern oceanic teal header paired with vibrant warm coral action buttons.',
    isDark: false,
    preview: {
      canvas: '#F2F9F8',
      header: '#0F766E',
      surface: '#FFFFFF',
      primary: '#EA580C',
      secondary: '#0F766E',
      accent: '#0D9488',
      text: '#0F2524',
      border: '#CBE3DF',
    },
    chart: {
      grid: '#CBE3DF',
      tick: '#0F2524',
      tickMuted: '#4A6B68',
      tooltipBg: '#FFFFFF',
      tooltipBorder: '#CBE3DF',
      tooltipText: '#0F2524',
      primary: '#0F766E',
      success: '#059669',
      warning: '#EA580C',
      danger: '#DC2626',
    },
  },
  {
    id: 'midnight_gold',
    nameAr: 'الليلي الكحلي والذهبي',
    nameEn: 'Midnight Navy & Gold',
    descAr: 'وضع داكن مريح للتركيز العالي يجمع بين الأزرق الليلي والسماوي والذهبي.',
    descEn: 'High-focus dark mode blending deep midnight navy, sky cyan, and warm gold.',
    isDark: true,
    preview: {
      canvas: '#0B1220',
      header: '#0F182B',
      surface: '#131D31',
      primary: '#F59E0B',
      secondary: '#38BDF8',
      accent: '#34D399',
      text: '#F1F5F9',
      border: '#24324D',
    },
    chart: {
      grid: '#24324D',
      tick: '#E2E8F0',
      tickMuted: '#94A3B8',
      tooltipBg: '#131D31',
      tooltipBorder: '#334155',
      tooltipText: '#F1F5F9',
      primary: '#38BDF8',
      success: '#34D399',
      warning: '#F59E0B',
      danger: '#F87171',
    },
  },
  {
    id: 'royal_indigo',
    nameAr: 'البنفسجي الملكي والأزرق النيلي',
    nameEn: 'Royal Indigo & Plum',
    descAr: 'طابع أكاديمي أنيق يمزج بين البنفسجي الداكن والأزرق الياقوتي والوردي.',
    descEn: 'Prestigious academic palette mixing deep royal plum, sapphire blue, and rose.',
    isDark: false,
    preview: {
      canvas: '#F6F4FC',
      header: '#4C1D95',
      surface: '#FFFFFF',
      primary: '#5B21B6',
      secondary: '#2563EB',
      accent: '#E11D48',
      text: '#1E1B4B',
      border: '#DFD8F2',
    },
    chart: {
      grid: '#DFD8F2',
      tick: '#1E1B4B',
      tickMuted: '#5B567D',
      tooltipBg: '#FFFFFF',
      tooltipBorder: '#DFD8F2',
      tooltipText: '#1E1B4B',
      primary: '#2563EB',
      success: '#059669',
      warning: '#D97706',
      danger: '#E11D48',
    },
  },
];

export function isValidThemeId(val: unknown): val is ThemeId {
  return typeof val === 'string' && THEME_PRESETS.some((p) => p.id === val);
}

export function getThemePreset(id: ThemeId): ThemePreset {
  return THEME_PRESETS.find((p) => p.id === id) || THEME_PRESETS[0];
}
