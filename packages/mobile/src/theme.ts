import { color, fontSize, radius, shadow, space } from '@mashaweer/shared';

/**
 * The street-sign design system for the Expo apps. Values come from @mashaweer/shared/tokens,
 * the same source as the admin's CSS variables; see DESIGN.md.
 */
export const colors = {
  ...color,
  /** Kept for older call sites: the brand colour is the petrol enamel now. */
  brand: color.sign,
  text: color.ink,
  border: color.lineStrong,
  background: color.ground,
};

export const spacing = { xs: space[1], sm: space[2], md: space[4], lg: space[6], xl: space[8] };
export { fontSize, radius, shadow, space };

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
