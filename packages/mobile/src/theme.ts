import { fontSize, radius, schemeFor, space, themes, type Scheme } from '@mashaweer/shared';
import { Appearance, Platform, type ViewStyle } from 'react-native';

/**
 * The glass design system for the Expo apps. Values come from @mashaweer/shared/tokens,
 * the same source as the admin's CSS variables; see DESIGN.md.
 */

/** A browser build (the tests) can be told which look to wear. */
function chosen(): Scheme | null {
  if (Platform.OS !== 'web') return null;
  const saved = (globalThis as { localStorage?: { getItem(k: string): string | null } }).localStorage?.getItem('mashaweer-scheme');
  return saved === 'light' || saved === 'dark' ? saved : null;
}

// Installed builds were made for the light look only; this hands the choice back to the phone.
if (Platform.OS !== 'web') Appearance.setColorScheme?.('unspecified');

export function schemeNow(): Scheme {
  return chosen() ?? schemeFor(Appearance.getColorScheme?.(), new Date().getHours());
}

/** Decided once, when the app starts: every stylesheet is built from it. UpdateBar restarts into the other. */
export const scheme = schemeNow();

const theme = themes[scheme];

export const colors = {
  ...theme.colors,
  /** Kept for older call sites: the brand colour is the petrol enamel now. */
  brand: theme.colors.sign,
  text: theme.colors.ink,
  border: theme.colors.lineStrong,
  background: theme.colors.ground,
};
export const shadow = theme.shadow;

/** A gradient over a view's own colour. Both React Native and the browser read the CSS words. */
export const gradient = (image: string) => ({ backgroundImage: image }) as ViewStyle;

/** The pieces of the look, to spread into a stylesheet. */
export const glass = {
  /** Behind a whole screen. */
  page: { backgroundColor: colors.ground, ...gradient(theme.glass.page) },
  /** The petrol bar at the top. */
  header: { backgroundColor: theme.colors.sign, ...gradient(theme.glass.header) },
  /** A see-through card with a white edge and a soft shadow. */
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: theme.glass.rim,
    borderRadius: radius.lg,
    boxShadow: theme.shadow.card,
    ...gradient(theme.glass.sheen),
  },
  /** The main button. */
  button: { backgroundColor: theme.colors.sign, boxShadow: theme.shadow.button, ...gradient(theme.glass.button) },
  /** A sheet or menu over the screen: the same ground, solid. */
  sheet: { backgroundColor: colors.surfaceSolid, ...gradient(theme.glass.sheen) },
  band: {
    info: gradient(theme.glass.band.info),
    success: gradient(theme.glass.band.success),
    warning: gradient(theme.glass.band.warning),
    danger: gradient(theme.glass.band.danger),
  },
  notice: { backgroundColor: theme.colors.sign, ...gradient(theme.glass.notice) },
  rim: theme.glass.rim,
};

export const spacing = { xs: space[1], sm: space[2], md: space[4], lg: space[6], xl: space[8] };
export { fontSize, radius, space };

/**
 * Readex Pro is loaded as four static weights (see useAppFonts). On Android a custom family ignores
 * fontWeight, so pick the weight through the family name. 650 (bold) maps to SemiBold on mobile.
 */
export const font = {
  regular: 'ReadexPro_400Regular',
  medium: 'ReadexPro_500Medium',
  semibold: 'ReadexPro_600SemiBold',
  bold: 'ReadexPro_600SemiBold',
  heavy: 'ReadexPro_700Bold',
} as const;

/** Smallest comfortable touch target. */
export const touch = 48;
