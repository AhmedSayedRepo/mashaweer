import { Body, Button, ErrorText, Field, Menu, MenuRow, Panel, Screen, StatusNote, colors, font, fontSize, radius, space } from '@mashaweer/mobile';
import { searchCustomers, toLocalEgyptPhone } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Customer } from '../lib/customers';

export type CustomerForm = { id: string | null; phone: string; name: string; address: string };
export type ImportPreview = { count: number; skipped: number };

type Props = {
  customers: Customer[] | null;
  onPickFile: () => void;
  preview: ImportPreview | null;
  onConfirmImport: () => void;
  onCancelImport: () => void;
  importing: boolean;
  imported: number | null;
  onDelete: (c: Customer) => void;
  deleting: string | null;
  /** The customer being added (id null) or edited. */
  form: CustomerForm | null;
  onForm: (f: CustomerForm | null) => void;
  onSave: () => void;
  saving: boolean;
  error: string;
};

export function CustomerBook(p: Props) {
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const shown = p.customers ? (query.trim() ? searchCustomers(p.customers, query, 100) : p.customers.slice(0, 100)) : [];
  return (
    <Screen tabbed sign={{ title: 'العملاء والعناوين' }}>
      <Body muted>أي عميل تطلبله طيار بيتحفظ هنا لوحده بعنوانه، والمرة الجاية تكتب أول الرقم وتختاره.</Body>
      {p.form?.id === null ? <CustomerEditor {...p} form={p.form} /> : <Button testID="customer-add" icon="account-plus-outline" title="ضيف عميل" onPress={() => p.onForm({ id: null, phone: '', name: '', address: '' })} />}
      <Field label="دوّر" placeholder="رقم، اسم، أو عنوان" value={query} onChangeText={setQuery} />

      {!importOpen && !p.preview && p.imported == null ? (
        <Menu>
          <MenuRow testID="import-open" icon="file-upload-outline" title="استيراد عملاء من ملف" detail="من برنامج الكاشير أو Excel (CSV)" onPress={() => setImportOpen(true)} />
        </Menu>
      ) : (
      <Panel title="استيراد من ملف">
        <Body muted>
          طلّع قائمة العملاء من برنامج الكاشير أو من Excel كملف CSV (Save as CSV). لازم يبقى فيه عمود للموبايل، والاسم والعنوان لو موجودين.
        </Body>
        {p.preview ? (
          <>
            <StatusNote tone={p.preview.count ? 'success' : 'warning'} title={p.preview.count ? `لقينا ${p.preview.count} عميل` : 'مالقيناش أرقام موبايل في الملف'}>
              {p.preview.skipped ? `${p.preview.skipped} سطر من غير رقم موبايل صحيح هيتسابوا.` : undefined}
            </StatusNote>
            {p.preview.count ? <Button testID="import-confirm" title="استورد" onPress={p.onConfirmImport} loading={p.importing} /> : null}
            <Button variant="quiet" title="إلغاء" onPress={() => { p.onCancelImport(); setImportOpen(false); }} />
          </>
        ) : (
          <Button testID="import-pick" variant="secondary" icon="file-document-outline" title="اختار ملف CSV" onPress={p.onPickFile} />
        )}
        {p.imported != null ? <StatusNote tone="success" title={`اتحفظ ${p.imported} عميل`} /> : null}
        <ErrorText>{p.error}</ErrorText>
      </Panel>
      )}
      {!importOpen && !p.form ? <ErrorText>{p.error}</ErrorText> : null}
      {p.customers === null ? <Body muted>بنحمّل…</Body> : null}
      {p.customers?.length === 0 ? <Body muted>لسه مفيش عملاء محفوظين.</Body> : null}
      {p.customers && p.customers.length > 0 ? (
        <Body muted>
          {p.customers.length} عميل{shown.length === 100 ? ' · بيظهر أول 100، دوّر عشان تلاقي الباقي' : ''}
        </Body>
      ) : null}
      {shown.map((c) => p.form?.id === c.id ? <CustomerEditor key={c.id} {...p} form={p.form} /> : (
        <View key={c.id} style={styles.card} testID={`book-${c.phone}`}>
          <Text style={styles.name}>
            {c.name || 'من غير اسم'} · <Text style={styles.meta}>{toLocalEgyptPhone(c.phone)}</Text>
          </Text>
          {c.address ? <Text style={styles.meta}>{c.address}</Text> : null}
          <View style={styles.foot}>
            <Text style={styles.meta}>{c.orders_count ? `${c.orders_count} أوردر` : 'مستورد'}{c.lat != null ? ' · مكانه محفوظ' : ''}</Text>
            {confirm === c.id ? (
              <Text
                accessibilityRole="button"
                style={styles.danger}
                onPress={() => {
                  setConfirm(null);
                  p.onDelete(c);
                }}
              >
                {p.deleting === c.id ? 'بنمسح…' : 'متأكد؟ امسح'}
              </Text>
            ) : (
              <View style={styles.links}>
                <Text
                  testID={`customer-edit-${c.phone}`}
                  accessibilityRole="button"
                  style={styles.link}
                  onPress={() => p.onForm({ id: c.id, phone: toLocalEgyptPhone(c.phone), name: c.name, address: c.address })}
                >
                  عدّل
                </Text>
                <Text accessibilityRole="button" style={styles.danger} onPress={() => setConfirm(c.id)}>
                  امسح
                </Text>
              </View>
            )}
          </View>
        </View>
      ))}
    </Screen>
  );
}

function CustomerEditor({ form, onForm, onSave, saving, error }: Pick<Props, 'onForm' | 'onSave' | 'saving' | 'error'> & { form: CustomerForm }) {
  const set = (patch: Partial<CustomerForm>) => onForm({ ...form, ...patch });
  return (
    <Panel title={form.id ? 'تعديل العميل' : 'عميل جديد'}>
      <Field testID="customer-phone" label="رقم الموبايل" value={form.phone} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" ltr />
      <Field testID="customer-name" label="الاسم" value={form.name} onChangeText={(name) => set({ name })} />
      <Field testID="customer-address" label="العنوان" value={form.address} onChangeText={(address) => set({ address })} hint={form.id ? 'لو غيّرت العنوان، مكانه المحفوظ على الخريطة بيتمسح وتحدده مع أول أوردر.' : undefined} />
      <ErrorText>{error}</ErrorText>
      <Button testID="customer-save" title="احفظ" onPress={onSave} loading={saving} />
      <Button variant="quiet" title="إلغاء" onPress={() => onForm(null)} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', gap: space[4] },
  card: { gap: 2, padding: space[4], backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line },
  name: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.sign, padding: space[1] },
  danger: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.danger, padding: space[1] },
});
