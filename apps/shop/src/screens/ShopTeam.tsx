import { Actions, Action, Body, Button, Columns, ErrorText, Field, Grid, Panel, useWide, Pill, Screen, SectionTitle, StatusNote, colors, font, fontSize } from '@mashaweer/mobile';
import { type Tables, toLocalEgyptPhone, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

export type Employee = Pick<Tables<'shop_staff'>, 'id' | 'name' | 'phone' | 'user_id'>;

type Props = {
  staff: Employee[] | null | undefined;
  name: string;
  phone: string;
  onName: (v: string) => void;
  onPhone: (v: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  error: string;
  busy: boolean;
  onBack: () => void;
  onRefresh: () => void;
};

/** The people who run the shop's orders with the owner. */
export function ShopTeam({ staff, name, phone, onName, onPhone, onAdd, onRemove, error, busy, onBack, onRefresh }: Props) {
  const [removing, setRemoving] = useState<string | null>(null);
  const wide = useWide();
  const add = (
    <>
      <Panel title={tr('ضيف موظف')}>
        <Body muted>{tr('يطلب طيارين ويشوف الأوردرات والعملاء. الدفعات وإجمالي الشهور ليك إنت بس.')}</Body>
        <Field testID="staff-name" label={tr('الاسم')} value={name} onChangeText={onName} maxLength={60} />
        <Field testID="staff-phone" label={tr('رقم الموبايل')} hint={tr('الرقم اللي هيدخل بيه على التطبيق.')} keyboardType="phone-pad" ltr value={phone} onChangeText={onPhone} />
        <ErrorText>{error}</ErrorText>
        <Button testID="staff-add" title={tr('ضيف')} onPress={onAdd} loading={busy} />
      </Panel>
    </>
  );
  const people = (
    <>
      {staff?.length ? <SectionTitle>{tr('موظفين المحل')}</SectionTitle> : null}
      <Grid min={300}>
      {staff?.map((e) => (
        <Panel key={e.id} title={e.name} aside={<Pill label={e.user_id ? tr('شغال معاك') : tr('لسه مدخلش')} tone={e.user_id ? 'success' : 'warning'} />}>
          <Text testID={`staff-${e.phone}`} style={styles.phone}>{`\u2066${toLocalEgyptPhone(e.phone)}\u2069`}</Text>
          {e.user_id ? null : <Body muted>{tr('ينزّل تطبيق المحل ويدخل بالرقم ده، وهيلاقي محلك.')}</Body>}
          {removing === e.id ? (
            <StatusNote tone="danger" title={tr('تشيل {0}؟', e.name)}>{tr('مش هيشوف أي حاجة في المحل من دلوقتي.')}</StatusNote>
          ) : null}
          <Actions>
            {removing === e.id ? (
              <>
                <Action testID="staff-remove-confirm" icon="check" label={tr('أيوه، شيله')} tone="danger" onPress={() => onRemove(e.id)} />
                <Action icon="close" label={tr('لأ')} onPress={() => setRemoving(null)} />
              </>
            ) : (
              <Action testID={`staff-remove-${e.phone}`} icon="account-remove-outline" label={tr('شيله')} tone="danger" onPress={() => setRemoving(e.id)} />
            )}
          </Actions>
        </Panel>
      ))}
      </Grid>
    </>
  );
  return (
    <Screen sign={{ title: tr('الموظفين'), onBack }} onRefresh={onRefresh}>
      {wide ? <Columns firstWidth={380} first={add} second={people} /> : <>{add}{people}</>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  phone: { fontFamily: font.regular, fontSize: fontSize.lg, color: colors.ink, fontVariant: ['tabular-nums'] },
});
