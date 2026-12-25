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

export const radius = { xs: 4, sm: 6, md: 8, lg: 12, pill: 999 } as const;

/**
 * A soft shadow under cards and buttons, as CSS `box-shadow` values; React Native takes the same
 * strings in `boxShadow` (Android 9 and up draws them).
 */
export const shadow = {
  card: '0px 2px 10px rgba(16, 35, 43, 0.10)',
  button: '0px 3px 8px rgba(7, 63, 88, 0.24)',
} as const;

/** Type scale (px). Ratio ~1.15, product UI. */
export const fontSize = { xs: 12, sm: 13, md: 14, lg: 16, xl: 19, '2xl': 23, '3xl': 28 } as const;

export const fontWeight = { regular: 400, medium: 500, semibold: 600, bold: 650, heavy: 700 } as const;

/** Readex Pro covers Arabic and Latin with one design. Self-hosted on web, bundled with expo-font on mobile. */
export const fontFamily = { ui: 'Readex Pro Variable' } as const;

function kebab(key: string) {
  return key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

/** Tokens as CSS custom properties (`--color-sign`, `--space-4`, ...) for a `:root` block. */
export function cssVariables(): string {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(color)) lines.push(`--color-${kebab(k)}: ${v};`);
  for (const [k, v] of Object.entries(space)) lines.push(`--space-${k}: ${v}px;`);
  for (const [k, v] of Object.entries(radius)) lines.push(`--radius-${k}: ${v}px;`);
  for (const [k, v] of Object.entries(fontSize)) lines.push(`--text-${k}: ${v / 16}rem;`);
  for (const [k, v] of Object.entries(shadow)) lines.push(`--shadow-${k}: ${v};`);
  return `:root{${lines.join('')}}`;
}
