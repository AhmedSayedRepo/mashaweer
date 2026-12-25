/**
 * Mashaweer design tokens: one source for the admin (CSS variables) and the Expo apps (StyleSheet values).
 * World: Cairo enamel street signs. Petrol-blue enamel carries the shell and primary actions, white lettering on it,
 * deep petrol ink on a pale grey-teal ground. Green / amber / red are reserved for state.
 */
export const color = {
  sign: '#0A5677', // petrol enamel: shell, primary buttons, links, focus
  signDeep: '#073F58', // pressed / hover on blue
  signTint: '#E5F1F6', // selected rows, active nav on light ground
  onSign: '#FFFFFF', // lettering on blue
  onSignMuted: '#BFD9E5', // secondary lettering on blue
  signKeyline: 'rgba(255,255,255,0.55)', // the white inset frame of a street sign

  ink: '#10232B',
  inkSoft: '#31454D',
  muted: '#586A71',
  line: '#D5DFE3',
  lineStrong: '#B3C3CA',
  ground: '#F1F5F6',
  surface: '#FFFFFF',

  success: '#137A3F',
  successBg: '#E6F4EC',
  warning: '#9A5B00',
  warningBg: '#FDF2DE',
  danger: '#B3261E',
  dangerBg: '#FBEAE8',
} as const;

/** 4px base spacing scale. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

export const radius = { xs: 4, sm: 8, md: 12, lg: 20, pill: 999 } as const;

/**
 * A soft shadow under cards and buttons, as CSS `box-shadow` values; React Native takes the same
 * strings in `boxShadow` (Android 9 and up draws them).
 */
export const shadow = {
  card: '0px 8px 24px rgba(11, 42, 58, 0.14)',
  button: '0px 4px 12px rgba(7, 63, 88, 0.24)',
} as const;

/** Type scale (px). Ratio ~1.15, product UI. */
export const fontSize = { xs: 12, sm: 13, md: 14, lg: 16, xl: 19, '2xl': 23, '3xl': 28 } as const;

export const fontWeight = { regular: 400, medium: 500, semibold: 600, bold: 650, heavy: 700 } as const;

/** Readex Pro covers Arabic and Latin with one design. Self-hosted on web, bundled with expo-font on mobile. */
export const fontFamily = { ui: 'Readex Pro Variable' } as const;

/*
 * The glass look (approved 2026-12-25): a soft pale ground with blurred pools of colour, see-through
 * cards with a white rim, and a petrol header. At night the same glass over deep petrol.
 * `color` above stays as the flat palette (mail, maps, exports); screens use `themes`.
 */
export type Scheme = 'light' | 'dark';

/** Roles the screens use that the flat palette doesn't have. */
const roles = {
  accent: color.sign, // petrol lettering and icons on the ground or a card
  heading: color.signDeep, // card headings
  surfaceSolid: color.surface, // sheets, menus and bars, where nothing may show through
  well: 'rgba(16, 35, 43, 0.05)', // a box set into a card
  dangerFill: color.danger, // state colour behind white lettering
  warningFill: color.warning,
};

export type Palette = Record<keyof typeof color | keyof typeof roles, string>;

const pool = (size: number, at: string, rgb: string, alpha: number) =>
  `radial-gradient(circle ${size}px at ${at}, rgba(${rgb}, ${alpha}) 0%, rgba(${rgb}, ${alpha * 0.55}) 45%, rgba(${rgb}, 0) 100%)`;
const fade = (rgb: string, from: number, to: number) => `linear-gradient(to left, rgba(${rgb}, ${from}) 0%, rgba(${rgb}, ${to}) 100%)`;

export type Glass = {
  /** Behind a whole screen. */
  page: string;
  /** The petrol bar at the top, and the web rail. */
  header: string;
  /** The light across the top of a card. */
  sheen: string;
  /** The white edge of a card. */
  rim: string;
  /** The primary button. */
  button: string;
  /** A card's heading band, and a small notice, by state. */
  band: Record<'info' | 'success' | 'warning' | 'danger', string>;
  /** The bar that offers an update or says what is new. */
  notice: string;
};

export const themes: Record<Scheme, { colors: Palette; glass: Glass; shadow: { card: string; button: string } }> = {
  light: {
    colors: {
      ...color,
      ...roles,
      surface: 'rgba(255, 255, 255, 0.62)',
      line: 'rgba(16, 35, 43, 0.10)',
      lineStrong: 'rgba(16, 35, 43, 0.20)',
      ground: '#EEF4F6',
      signTint: 'rgba(10, 86, 119, 0.09)',
      successBg: 'rgba(47, 195, 163, 0.17)',
      warningBg: 'rgba(255, 181, 71, 0.22)',
      dangerBg: 'rgba(255, 122, 107, 0.20)',
    },
    glass: {
      page: [
        pool(200, '94% 20%', '255, 170, 150', 0.2),
        pool(250, '4% 40%', '143, 211, 232', 0.6),
        pool(220, '90% 66%', '255, 208, 138', 0.45),
        pool(260, '8% 88%', '134, 224, 200', 0.55),
        pool(200, '80% 100%', '169, 184, 255', 0.4),
        'linear-gradient(to bottom, #EAF4F7 0%, #F1F3F5 55%, #E9F3F1 100%)',
      ].join(', '),
      header: 'linear-gradient(to bottom left, #0F7C9C 0%, #0A5677 60%, #073F58 100%)',
      sheen: 'linear-gradient(to bottom, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0) 48%)',
      rim: 'rgba(255, 255, 255, 0.92)',
      button: 'linear-gradient(to bottom left, #137D9D 0%, #0A5677 55%, #084A68 100%)',
      band: {
        info: fade('10, 120, 160', 0.16, 0.03),
        success: fade('47, 195, 163', 0.28, 0.04),
        warning: fade('255, 181, 71', 0.36, 0.05),
        danger: fade('255, 122, 107', 0.34, 0.05),
      },
      notice: 'linear-gradient(to bottom left, #1C86A4 0%, #2A93AC 55%, #35A0AE 100%)',
    },
    shadow: { card: shadow.card, button: shadow.button },
  },
  dark: {
    colors: {
      ...color,
      sign: '#0F7797',
      signDeep: '#0A5677',
      signTint: 'rgba(154, 220, 240, 0.15)',
      onSignMuted: '#D3E8F0',
      signKeyline: 'rgba(255, 255, 255, 0.45)',
      ink: '#FFFFFF',
      inkSoft: '#D4E6EE',
      muted: '#AFCBD7',
      line: 'rgba(255, 255, 255, 0.14)',
      lineStrong: 'rgba(255, 255, 255, 0.30)',
      ground: '#063248',
      surface: 'rgba(255, 255, 255, 0.10)',
      success: '#86EBD0',
      successBg: 'rgba(63, 224, 190, 0.16)',
      warning: '#FFD27A',
      warningBg: 'rgba(255, 181, 71, 0.18)',
      danger: '#FFA39B',
      dangerBg: 'rgba(255, 107, 107, 0.20)',
      accent: '#9ADCF0',
      heading: '#FFFFFF',
      surfaceSolid: '#0C3B52',
      well: 'rgba(255, 255, 255, 0.08)',
      dangerFill: '#C4453D',
      warningFill: '#9A6200',
    },
    glass: {
      page: [
        pool(220, '10% 6%', '43, 179, 200', 0.4),
        pool(200, '94% 32%', '150, 110, 170', 0.12),
        pool(250, '2% 64%', '20, 163, 139', 0.34),
        pool(250, '92% 84%', '59, 111, 224', 0.3),
        'linear-gradient(to bottom, #0A5F7D 0%, #094C6B 30%, #063751 65%, #04222F 100%)',
      ].join(', '),
      header: 'linear-gradient(to bottom left, #11809E 0%, #0A5A7A 55%, #084563 100%)',
      sheen: 'linear-gradient(to bottom, rgba(255, 255, 255, 0.10) 0%, rgba(255, 255, 255, 0) 48%)',
      rim: 'rgba(255, 255, 255, 0.24)',
      button: 'linear-gradient(to bottom left, #1791AF 0%, #0F7797 55%, #0B648A 100%)',
      band: {
        info: fade('154, 220, 240', 0.16, 0.02),
        success: fade('63, 224, 190', 0.22, 0.02),
        warning: fade('255, 181, 71', 0.26, 0.02),
        danger: fade('255, 107, 107', 0.32, 0.03),
      },
      notice: 'linear-gradient(to bottom left, #13708C 0%, #176F86 55%, #1C7A82 100%)',
    },
    shadow: { card: '0px 8px 24px rgba(0, 10, 16, 0.34)', button: '0px 4px 12px rgba(0, 10, 16, 0.38)' },
  },
};

/** Night glass when the phone is in dark mode, and by itself from 7 in the evening to 6 in the morning. */
export function schemeFor(system: string | null | undefined, hour: number): Scheme {
  return system === 'dark' || hour >= 19 || hour < 6 ? 'dark' : 'light';
}

function kebab(key: string) {
  return key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

/** The flat tokens the public pages (landing, tracking) are still drawn with. */
export function flatCssVariables(): string {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(color)) lines.push(`--color-${kebab(k)}: ${v};`);
  for (const [k, v] of Object.entries(space)) lines.push(`--space-${k}: ${v}px;`);
  for (const [k, v] of Object.entries({ xs: 4, sm: 6, md: 8, lg: 12, pill: 999 })) lines.push(`--radius-${k}: ${v}px;`);
  for (const [k, v] of Object.entries(fontSize)) lines.push(`--text-${k}: ${v / 16}rem;`);
  lines.push('--shadow-card: 0px 2px 10px rgba(16, 35, 43, 0.10);', '--shadow-button: 0px 3px 8px rgba(7, 63, 88, 0.24);');
  return `:root{${lines.join('')}}`;
}

/** Tokens as CSS custom properties (`--color-sign`, `--space-4`, ...): light in `:root`, night under `[data-theme=dark]`. */
export function cssVariables(): string {
  const themed = (scheme: Scheme) => {
    const { colors, glass, shadow: shadows } = themes[scheme];
    const lines: string[] = [];
    for (const [k, v] of Object.entries(colors)) lines.push(`--color-${kebab(k)}: ${v};`);
    for (const [k, v] of Object.entries(shadows)) lines.push(`--shadow-${k}: ${v};`);
    lines.push(`--glass-page: ${glass.page};`, `--glass-header: ${glass.header};`, `--glass-sheen: ${glass.sheen};`);
    lines.push(`--glass-rim: ${glass.rim};`, `--glass-button: ${glass.button};`, `--glass-notice: ${glass.notice};`);
    for (const [k, v] of Object.entries(glass.band)) lines.push(`--glass-band-${k}: ${v};`);
    return lines.join('');
  };
  const lines: string[] = [];
  for (const [k, v] of Object.entries(space)) lines.push(`--space-${k}: ${v}px;`);
  for (const [k, v] of Object.entries(radius)) lines.push(`--radius-${k}: ${v}px;`);
  for (const [k, v] of Object.entries(fontSize)) lines.push(`--text-${k}: ${v / 16}rem;`);
  return `:root{${themed('light')}${lines.join('')}}:root[data-theme=dark]{${themed('dark')}}`;
}
