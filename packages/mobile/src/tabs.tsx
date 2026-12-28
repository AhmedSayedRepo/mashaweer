import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, fontSize } from './theme';
import { Icon, useWide, type IconName } from './ui';

/** Bottom tab bar in the house style: white bar, petrol for the current tab, muted for the rest. */
export const tabScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.accent,
  tabBarInactiveTintColor: colors.muted,
  tabBarStyle: { backgroundColor: colors.surfaceSolid, borderTopColor: colors.line, paddingTop: 4 },
  tabBarLabelStyle: { fontFamily: font.semibold, fontSize: fontSize.xs + 1, lineHeight: 20 },
} as const;

/**
 * The tab bar with its height spelled out: room for the icon and a Readex Pro label, plus the
 * phone's own bottom bar (Android's 3-button navigation or the gesture handle) underneath it.
 * Left to the default 49 pt, the taller Arabic label slid down under Android's navigation buttons.
 */
export function useTabScreenOptions() {
  const { bottom } = useSafeAreaInsets();
  // On a computer the tabs stand at the side, where reading starts.
  if (useWide()) {
    return {
      ...tabScreenOptions,
      tabBarPosition: 'left',
      tabBarLabelPosition: 'beside-icon',
      tabBarActiveBackgroundColor: colors.signTint,
      tabBarStyle: { backgroundColor: colors.surfaceSolid, borderColor: colors.line, width: 210, paddingTop: 16, paddingHorizontal: 6 },
      tabBarItemStyle: { borderRadius: 12, marginBottom: 4 },
    } as const;
  }
  return {
    ...tabScreenOptions,
    tabBarStyle: { ...tabScreenOptions.tabBarStyle, height: 72 + bottom, paddingTop: 6, paddingBottom: bottom + 6 },
    tabBarItemStyle: { paddingVertical: 2 },
  };
}

/** tabBarIcon for a tab: the outline icon when idle, the filled one when selected. */
export function TabIcon(idle: IconName, active: IconName) {
  function TabBarIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return <Icon name={focused ? active : idle} color={String(color)} size={24} />;
  }
  return TabBarIcon;
}
