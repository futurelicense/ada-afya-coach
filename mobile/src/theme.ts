/** WeFit design tokens. One source of truth for every native screen. */

export const color = {
  brand: '#1b9e6f',
  brandDeep: '#0f6e4d',
  brandSoft: '#e3f5ed',
  sun: '#f59f0b',
  sunSoft: '#fff3dc',
  water: '#2f8fe0',
  waterSoft: '#e4f1fc',
  coral: '#ef5b4c',
  coralSoft: '#fde9e6',
  violet: '#7c5ce0',
  violetSoft: '#eee9fc',

  bg: '#f6faf8',
  surface: '#ffffff',
  surfaceAlt: '#eef4f1',
  border: '#e2ebe7',
  ink: '#0f1f1a',
  inkSoft: '#4b5d57',
  inkMute: '#8a9a94',
  onBrand: '#ffffff',
  danger: '#d93b2b',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

export const type = {
  hero: { fontSize: 34, lineHeight: 40, fontWeight: '800' as const, letterSpacing: -0.6 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '800' as const, letterSpacing: -0.4 },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' as const },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '500' as const },
  caption: { fontSize: 11, lineHeight: 14, fontWeight: '700' as const, letterSpacing: 0.6 },
  stat: { fontSize: 24, lineHeight: 28, fontWeight: '800' as const, letterSpacing: -0.4 },
} as const;

export const shadow = {
  card: {
    shadowColor: '#0f3d2c',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  lifted: {
    shadowColor: '#0f3d2c',
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
} as const;
