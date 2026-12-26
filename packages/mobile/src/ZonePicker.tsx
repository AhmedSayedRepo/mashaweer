import type { Tables } from '@mashaweer/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getSupabase } from './supabase';
import { colors, font, fontSize, radius, space, touch } from './theme';
import { Body, ErrorText } from './ui';
import { tr } from '@mashaweer/shared';

type Zone = Pick<Tables<'zones'>, 'id' | 'name'>;

export function ZonePicker({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getSupabase()
      .from('zones')
      .select('id, name')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error }) => {
        if (error) setError(tr('مقدرناش نجيب المناطق. اتأكد من النت.'));
        setZones(data ?? []);
      });
  }, []);

  return <ZoneOptions zones={zones} error={error} value={value} onChange={onChange} />;
}

/** The zone choices as street plaques: the chosen one turns petrol with white lettering. */
export function ZoneOptions({
  zones,
  error,
  value,
  onChange,
}: {
  zones: Zone[] | null;
  error?: string;
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <View style={{ gap: space[2] }} accessibilityRole="radiogroup">
      <Text style={styles.label}>{tr('المنطقة')}</Text>
      {!zones ? <Body muted>{tr('بنحمّل المناطق...')}</Body> : null}
      <ErrorText>{error}</ErrorText>
      {zones && zones.length === 0 && !error ? <Body muted>{tr('مفيش مناطق شغّالة دلوقتي.')}</Body> : null}
      <View style={styles.list}>
        {zones?.map((z) => {
          const on = value === z.id;
          return (
            <Pressable
              key={z.id}
              testID={`zone-${z.name}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              onPress={() => onChange(z.id)}
              style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && !on && { backgroundColor: colors.signTint }]}
            >
              <View style={[styles.keyline, on && styles.keylineOn]}>
                <Text style={[styles.optionText, on && { color: colors.onSign }]}>{z.name}</Text>
                {on ? <Text style={styles.check}>✓</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  option: {
    minHeight: touch,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    padding: 3,
  },
  optionOn: { backgroundColor: colors.sign },
  keyline: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.xs,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  keylineOn: { borderColor: colors.signKeyline },
  optionText: { fontFamily: font.heavy, fontSize: fontSize.lg, color: colors.accent },
  check: { fontFamily: font.heavy, fontSize: fontSize.lg, color: colors.onSign },
});
