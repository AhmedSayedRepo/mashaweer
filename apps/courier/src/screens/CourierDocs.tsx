import { Body, Button, ErrorText, Panel, Pill, colors, font, space } from '@mashaweer/mobile';
import { Text, View } from 'react-native';
import type { DocKind, DocSource } from '../lib/docs';
import { tr } from '@mashaweer/shared';

const DOCS: { kind: DocKind; title: string }[] = [
  { kind: 'national_id', title: tr('البطاقة (الوش)') },
  { kind: 'license', title: tr('رخصة الموتوسيكل (اختياري)') },
];

type Props = {
  uploaded: Record<DocKind, boolean>;
  busy: DocKind | null;
  error: string;
  onPick: (kind: DocKind, source: DocSource) => void;
};

/** Pending couriers send their ID photo, and their licence if they like, for the admin to check. */
export function CourierDocs({ uploaded, busy, error, onPick }: Props) {
  const done = uploaded.national_id;
  return (
    <Panel title={tr('أوراقك')} aside={<Pill label={done ? tr('وصلت') : tr('ناقصة')} tone={done ? 'success' : 'warning'} />}>
      <Body muted>
        {done ? tr('الإدارة استلمت الصور. عايز تغيّر واحدة؟ صوّرها تاني.') : tr('صوّر في مكان منوّر، والكلام يبان واضح.')}
      </Body>
      {DOCS.map(({ kind, title }) => (
        <View key={kind} style={{ gap: space[2], paddingTop: space[2] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 15, color: colors.ink }}>{title}</Text>
            <Text
              testID={`doc-${kind}-state`}
              style={{ fontFamily: font.medium, fontSize: 13, color: uploaded[kind] ? colors.success : colors.warning }}
            >
              {uploaded[kind] ? tr('اترفعت ✓') : tr('لسه')}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <View style={{ flex: 1 }}>
              <Button
                testID={`doc-${kind}-camera`}
                title={uploaded[kind] ? tr('صوّر تاني') : tr('صوّر')}
                variant={uploaded[kind] ? 'secondary' : 'primary'}
                loading={busy === kind}
                onPress={() => onPick(kind, 'camera')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button title={tr('من الصور')} variant="quiet" disabled={busy !== null} onPress={() => onPick(kind, 'library')} />
            </View>
          </View>
        </View>
      ))}
      <ErrorText>{error}</ErrorText>
    </Panel>
  );
}
