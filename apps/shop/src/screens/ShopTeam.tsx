import { Actions, Action, Body, Button, ErrorText, Field, Panel, Pill, Screen, SectionTitle, StatusNote, colors, font, fontSize, space } from '@mashaweer/mobile';
import { type Tables, toLocalEgyptPhone } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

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
  return (
    <Screen sign={{ title: 'الموظفين', onBack }} onRefresh={onRefresh}>
      <Panel title="ضيف موظف">
        <Body muted>هيطلب طيارين ويشوف الأوردرات والعملاء زيك. الدفعات وإجمالي الشهور بيفضلوا ليك إنت بس.</Body>
        <Field testID="staff-name" label="الاسم" value={name} onChangeText={onName} maxLength={60} />
        <Field testID="staff-phone" label="رقم الموبايل" hint="الرقم اللي هيدخل بيه على التطبيق." keyboardType="phone-pad" ltr value={phone} onChangeText={onPhone} />
        <ErrorText>{error}</ErrorText>
        <Button testID="staff-add" title="ضيف" onPress={onAdd} loading={busy} />
      </Panel>

      {staff?.length ? <SectionTitle>موظفين المحل</SectionTitle> : null}
      {staff?.map((e) => (
        <Panel key={e.id}>
          <View style={styles.head} testID={`staff-${e.phone}`}>
            <Text style={styles.name}>{e.name}</Text>
            <Pill label={e.user_id ? 'شغال معاك' : 'لسه مدخلش'} tone={e.user_id ? 'success' : 'warning'} />
          </View>
          <Text style={styles.phone}>{`\u2066${toLocalEgyptPhone(e.phone)}\u2069`}</Text>
          {e.user_id ? null : <Body muted>خليه ينزّل تطبيق المحل ويدخل بالرقم ده، وهيظهرله اسم محلك.</Body>}
          {removing === e.id ? (
            <StatusNote tone="danger" title={`تشيل ${e.name}؟`}>
              مش هيشوف أي حاجة في المحل من دلوقتي.
            </StatusNote>
          ) : null}
          <Actions>
            {removing === e.id ? (
              <>
                <Action testID="staff-remove-confirm" icon="check" label="أيوه، شيله" tone="danger" onPress={() => onRemove(e.id)} />
                <Action icon="close" label="لأ" onPress={() => setRemoving(null)} />
              </>
            ) : (
              <Action testID={`staff-remove-${e.phone}`} icon="account-remove-outline" label="شيله" tone="danger" onPress={() => setRemoving(e.id)} />
            )}
          </Actions>
        </Panel>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] },
  name: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  phone: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.muted },
});
