import type { Tables } from '@mashaweer/shared';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { getSupabase } from './supabase';
import { colors, spacing } from './theme';
import { Body, ErrorText } from './ui';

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
        if (error) setError('مقدرناش نجيب المناطق. اتأكد من النت.');
        setZones(data ?? []);
      });
  }, []);

  if (!zones) return <Body muted>بنحمّل المناطق...</Body>;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontWeight: '600', color: colors.text }}>المنطقة</Text>
      <ErrorText>{error}</ErrorText>
      {zones.map((z) => (
        <Pressable
          key={z.id}
          testID={`zone-${z.name}`}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === z.id }}
          onPress={() => onChange(z.id)}
          style={{
            padding: spacing.md,
            borderRadius: 10,
            borderWidth: 2,
            borderColor: value === z.id ? colors.brand : colors.border,
          }}
        >
          <Text style={{ fontSize: 16, color: colors.text }}>{z.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}
