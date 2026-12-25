import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, space } from '@mashaweer/mobile';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNetwork } from '../lib/network';
import { todayView } from '../lib/today';
import { useNow } from '../lib/useNow';
import type { IconName } from './kit';

const ICONS: Record<string, [IconName, IconName]> = {
  index: ['today', 'today-outline'],
  orders: ['receipt', 'receipt-outline'],
  map: ['map', 'map-outline'],
  accounts: ['people', 'people-outline'],
  reports: ['bar-chart', 'bar-chart-outline'],
};

/** Bottom navigation: white bar, the current tab in petrol with a bar on top, and a count on Today. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { net } = useNetwork();
  const now = useNow();
  const attention = net ? todayView(net, now).attention : 0;
  return (
    <TabBarView
      routes={state.routes.map((r) => ({
        key: r.key,
        name: r.name,
        title: descriptors[r.key]?.options.title ?? r.name,
      }))}
      index={state.index}
      badge={{ index: attention }}
      onPress={(i) => {
        const route = state.routes[i]!;
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (state.index !== i && !event.defaultPrevented) navigateToTab(route.key);
      }}
    />
  );
}

export function TabBarView({
  routes,
  index,
  badge,
  onPress,
}: {
  routes: { key: string; name: string; title: string }[];
  index: number;
  badge?: Record<string, number>;
  onPress: (i: number) => void;
}) {
  return (
    <SafeAreaView edges={['bottom']} style={s.bar}>
      <View style={s.row} accessibilityRole="tablist">
        {routes.map((r, i) => {
          const on = i === index;
          const [active, idle] = ICONS[r.name] ?? ['ellipse', 'ellipse-outline'];
          const n = badge?.[r.name] ?? 0;
          return (
            <Pressable
              key={r.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={r.title}
              onPress={() => onPress(i)}
              style={s.item}
            >
              <View style={[s.topLine, on && { backgroundColor: colors.accent }]} />
              <View>
                <Ionicons name={on ? active : idle} size={24} color={on ? colors.accent : colors.muted} />
                {n > 0 ? (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{n > 99 ? '99+' : n}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[s.label, on && { color: colors.accent, fontFamily: font.bold }]} numberOfLines={1}>
                {r.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: colors.surfaceSolid, borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row' },
  item: { flex: 1, alignItems: 'center', gap: 2, paddingBottom: space[2], minHeight: 58 },
  topLine: {
    height: 3,
    alignSelf: 'stretch',
    marginHorizontal: space[3],
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    marginBottom: 6,
  },
  label: { fontFamily: font.medium, fontSize: 12, color: colors.muted },
  badge: {
    position: 'absolute',
    top: -4,
    end: -12,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.dangerFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surfaceSolid,
  },
  badgeText: { fontFamily: font.heavy, fontSize: 10, color: '#fff' },
});
