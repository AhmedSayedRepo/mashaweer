import type { ColorValue } from 'react-native';
import { colors, font, fontSize } from './theme';
import { Icon, type IconName } from './ui';

/** Bottom tab bar in the house style: white bar, petrol for the current tab, muted for the rest. */
export const tabScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.sign,
  tabBarInactiveTintColor: colors.muted,
  tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, paddingTop: 4 },
  tabBarLabelStyle: { fontFamily: font.semibold, fontSize: fontSize.xs + 1 },
} as const;

/** tabBarIcon for a tab: the outline icon when idle, the filled one when selected. */
export function TabIcon(idle: IconName, active: IconName) {
  function TabBarIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return <Icon name={focused ? active : idle} color={String(color)} size={24} />;
  }
  return TabBarIcon;
}
