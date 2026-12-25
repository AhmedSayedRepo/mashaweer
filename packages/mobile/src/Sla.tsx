import { SLA_COLORS, SLA_COLORS_NIGHT, SLA_STATE_AR, slaCounts, type Sla, type SlaState } from '@mashaweer/shared';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, font, fontSize, glass, radius, scheme, space } from './theme';

/** The pieces of an order that isn't delivered yet, coloured by how it stands against its shop's time. */

const TONES = scheme === 'dark' ? SLA_COLORS_NIGHT : SLA_COLORS;

/** The lettering colour of a state. */
export const slaInk = (sla: Sla | SlaState) => TONES[typeof sla === 'string' ? sla : sla.state].ink;

/** The wash on a card, from the side where reading starts (270deg is from the right). */
export function slaTint(sla: Sla): ViewStyle {
  const c = TONES[sla.state];
  return { backgroundImage: `linear-gradient(270deg, ${c.tint} 0%, ${c.clear} 65%)` };
}

/** Fills as the time is used up. */
export function SlaBar({ sla }: { sla: Sla }) {
  const [from, to] = TONES[sla.state].bar;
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
          <Text style={[s.count, { color: slaInk(state) }]}>{n[state]}</Text>
          <Text style={s.label}>{SLA_STATE_AR[state]}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.lineStrong, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill },
  summary: { flexDirection: 'row', paddingVertical: space[2], ...glass.card },
  total: { flex: 1, alignItems: 'center' },
  divider: { borderStartWidth: 1, borderStartColor: colors.line },
  count: { fontFamily: font.heavy, fontSize: fontSize.xl, fontVariant: ['tabular-nums'] },
  label: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.muted },
});
