import { SLA_COLORS, SLA_STATE_AR, slaCounts, type Sla, type SlaState } from '@mashaweer/shared';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, font, fontSize, radius, shadow, space } from './theme';

/** The pieces of an order that isn't delivered yet, coloured by how it stands against its shop's time. */

/** The wash on a card, from the side where reading starts (270deg is from the right). */
export function slaTint(sla: Sla): ViewStyle {
  const c = SLA_COLORS[sla.state];
  return { backgroundImage: `linear-gradient(270deg, ${c.tint} 0%, ${c.clear} 65%)` };
}

/** Fills as the time is used up. */
export function SlaBar({ sla }: { sla: Sla }) {
  const [from, to] = SLA_COLORS[sla.state].bar;
  return (
    <View style={s.track}>
      <View style={[s.fill, { width: `${Math.max(3, Math.round(sla.used * 100))}%`, backgroundColor: from, backgroundImage: `linear-gradient(270deg, ${from} 0%, ${to} 100%)` }]} />
    </View>
  );
}

const STATES: SlaState[] = ['late', 'near', 'ok'];

/** How many are late, nearly late and on time. */
export function SlaSummary({ views }: { views: Sla[] }) {
  const n = slaCounts(views);
  return (
    <View style={s.summary}>
      {STATES.map((state, i) => (
        <View key={state} testID={`sla-count-${state}`} style={[s.total, i > 0 && s.divider]}>
          <Text style={[s.count, { color: SLA_COLORS[state].ink }]}>{n[state]}</Text>
          <Text style={s.label}>{SLA_STATE_AR[state]}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  track: { height: 8, borderRadius: radius.pill, backgroundColor: 'rgba(16, 35, 43, 0.09)', overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill },
  summary: { flexDirection: 'row', paddingVertical: space[2], backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, boxShadow: shadow.card },
  total: { flex: 1, alignItems: 'center' },
  divider: { borderStartWidth: 1, borderStartColor: colors.line },
  count: { fontFamily: font.heavy, fontSize: fontSize.xl, fontVariant: ['tabular-nums'] },
  label: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.muted },
});
