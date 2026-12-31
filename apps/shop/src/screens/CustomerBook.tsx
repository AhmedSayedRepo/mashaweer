import { Body, Button, ErrorText, Field, Grid, Icon, Menu, MenuRow, Panel, Pill, Screen, StatusNote, useCustomerMessages, useShell, colors, font, fontSize, logged, radius, space, shadow, glass } from '@mashaweer/mobile';
import { customersCountAr, ordersCountAr, searchCustomers, toLocalEgyptPhone, tr, currentLang } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Customer } from '../lib/customers';

export type CustomerForm = { id: string | null; phone: string; name: string; address: string; email: string };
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
  /** This customer's finished orders, behind the count on the card. */
  onOrders?: (c: Customer) => void;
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
  const shell = useShell();
  const shown = p.customers ? (query.trim() ? searchCustomers(p.customers, query, 100) : p.customers.slice(0, 100)) : [];
  const importPanel = (
    <Panel title={tr('استيراد من ملف')}>
      <Body muted>{tr('طلّع قائمة العملاء من برنامج الكاشير أو من Excel كملف CSV (Save as CSV). لازم يبقى فيه عمود للموبايل، والاسم والعنوان لو موجودين.')}</Body>
      {p.preview ? (
        <>
          <StatusNote tone={p.preview.count ? 'success' : 'warning'} title={p.preview.count ? tr('لقينا {0} عميل', p.preview.count) : tr('مالقيناش أرقام موبايل في الملف')}>
            {p.preview.skipped ? tr('{0} سطر من غير رقم موبايل صحيح هيتسابوا.', p.preview.skipped) : undefined}
          </StatusNote>
          {p.preview.count ? <Button testID="import-confirm" title={tr('استورد')} onPress={p.onConfirmImport} loading={p.importing} /> : null}
          <Button variant="quiet" title={tr('إلغاء')} onPress={() => { p.onCancelImport(); setImportOpen(false); }} />
        </>
      ) : (
        <Button testID="import-pick" variant="secondary" icon="file-document-outline" title={tr('اختار ملف CSV')} onPress={p.onPickFile} />
      )}
      {p.imported != null ? <StatusNote tone="success" title={tr('اتحفظ {0} عميل', p.imported)} /> : null}
      <ErrorText>{p.error}</ErrorText>
    </Panel>
  );
  return (
    <Screen tabbed sign={{ title: tr('العملاء والعناوين') }}>
      <Body muted>{tr('عميلك بيتحفظ هنا لوحده بعنوانه. المرة الجاية اكتب أول الرقم واختاره.')}</Body>
      {shell ? (
        // Looking someone up, adding and importing on one line.
        <>
          <View style={styles.tools}>
            <View style={{ flex: 1 }}>
              <Field label={tr('دوّر')} placeholder={tr('رقم، اسم، أو عنوان')} value={query} onChangeText={setQuery} />
            </View>
            <Button testID="customer-add" icon="account-plus-outline" title={tr('ضيف عميل')} onPress={() => p.onForm({ id: null, phone: '', name: '', address: '', email: '' })} />
            <Button testID="import-open" variant="secondary" icon="file-upload-outline" title={tr('استيراد عملاء من ملف')} onPress={() => setImportOpen(true)} />
          </View>
          {p.form?.id === null ? <View style={styles.sheet}><CustomerEditor {...p} form={p.form} /></View> : null}
          {importOpen || p.preview || p.imported != null ? <View style={styles.sheet}>{importPanel}</View> : null}
        </>
      ) : (
        <>
          {p.form?.id === null ? <CustomerEditor {...p} form={p.form} /> : <Button testID="customer-add" icon="account-plus-outline" title={tr('ضيف عميل')} onPress={() => p.onForm({ id: null, phone: '', name: '', address: '', email: '' })} />}
          <Field label={tr('دوّر')} placeholder={tr('رقم، اسم، أو عنوان')} value={query} onChangeText={setQuery} />
          {!importOpen && !p.preview && p.imported == null ? (
            <Menu>
              <MenuRow testID="import-open" icon="file-upload-outline" title={tr('استيراد عملاء من ملف')} detail={tr('من برنامج الكاشير أو Excel (CSV)')} onPress={() => setImportOpen(true)} />
            </Menu>
          ) : (
            importPanel
          )}
        </>
      )}
      {!importOpen && !p.form ? <ErrorText>{p.error}</ErrorText> : null}
      {p.customers === null ? <Body muted>{tr('بنحمّل…')}</Body> : null}
      {p.customers?.length === 0 ? <Body muted>{tr('لسه مفيش عملاء محفوظين.')}</Body> : null}
      {p.customers && p.customers.length > 0 ? (
        <Body muted>
          {customersCountAr(p.customers.length)}
          {shown.length === 100 ? tr('. بيظهر أول 100، دوّر عشان تلاقي الباقي.') : ''}
        </Body>
      ) : null}
      <Grid min={340}>
      {shown.map((c) => p.form?.id === c.id ? <CustomerEditor key={c.id} {...p} form={p.form} /> : (
        <View key={c.id} style={[styles.card, shell && styles.cardFull]} testID={`book-${c.phone}`}>
          <View style={styles.cardHead}>
            <Text style={styles.name} numberOfLines={1}>
              {c.name || tr('من غير اسم')}
            </Text>
            {c.orders_count && p.onOrders ? (
              <Pressable testID={`customer-orders-${c.phone}`} accessibilityRole="button" onPress={logged('أوردرات العميل', () => p.onOrders!(c))} hitSlop={10} style={styles.count}>
                <Pill label={ordersCountAr(c.orders_count)} tone="info" />
                <Icon name={currentLang() === 'en' ? 'chevron-right' : 'chevron-left'} size={20} color={colors.accent} />
              </Pressable>
            ) : (
              <Pill label={c.orders_count ? ordersCountAr(c.orders_count) : tr('مستورد')} tone={c.orders_count ? 'info' : 'neutral'} />
            )}
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.phone}>{`\u2066${toLocalEgyptPhone(c.phone)}\u2069`}</Text>
            {c.address ? <Text style={styles.address}>{c.address}</Text> : null}
            {c.email ? <Text testID={`customer-email-of-${c.phone}`} style={styles.address}>{`\u2066${c.email}\u2069`}</Text> : null}
          </View>
          <View style={styles.foot}>
            <View style={styles.saved}>
              {c.lat != null ? (
                <>
                  <Icon name="map-marker-check-outline" size={18} color={colors.success} />
                  <Text style={styles.savedText}>{tr('مكانه محفوظ')}</Text>
                </>
              ) : null}
            </View>
            <View style={styles.links}>
              {confirm === c.id ? (
                <Pressable
                  accessibilityRole="button"
                  style={[styles.act, styles.actDanger]}
                  onPress={logged('امسح العميل', () => {
                    setConfirm(null);
                    p.onDelete(c);
                  })}
                >
                  <Text style={styles.danger}>{p.deleting === c.id ? tr('بنمسح…') : tr('متأكد؟ امسح')}</Text>
                </Pressable>
              ) : (
                <>
                  <Pressable
                    testID={`customer-edit-${c.phone}`}
                    accessibilityRole="button"
                    style={styles.act}
                    onPress={logged('عدّل العميل', () => p.onForm({ id: c.id, phone: toLocalEgyptPhone(c.phone), name: c.name, address: c.address, email: c.email }))}
                  >
                    <Text style={styles.link}>{tr('عدّل')}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" style={[styles.act, styles.actDanger]} onPress={() => setConfirm(c.id)}>
                    <Text style={styles.danger}>{tr('امسح')}</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </View>
      ))}
      </Grid>
    </Screen>
  );
}

function CustomerEditor({ form, onForm, onSave, saving, error }: Pick<Props, 'onForm' | 'onSave' | 'saving' | 'error'> & { form: CustomerForm }) {
  const set = (patch: Partial<CustomerForm>) => onForm({ ...form, ...patch });
  // The email is only for what goes to the customer.
  const messages = useCustomerMessages();
  return (
    <Panel title={form.id ? tr('تعديل العميل') : tr('عميل جديد')}>
      <Field testID="customer-phone" label={tr('رقم الموبايل')} value={form.phone} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" ltr />
      <Field testID="customer-name" label={tr('الاسم')} value={form.name} onChangeText={(name) => set({ name })} />
      <Field testID="customer-address" label={tr('العنوان')} value={form.address} onChangeText={(address) => set({ address })} hint={form.id ? tr('لو غيّرت العنوان، مكانه المحفوظ على الخريطة بيتمسح وتحدده مع أول أوردر.') : undefined} />
      {messages ? <Field testID="customer-email" label={tr('الإيميل (اختياري)')} value={form.email} onChangeText={(email) => set({ email })} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} ltr hint={tr('أول ما الطيار يستلم الأوردر، لينك المتابعة وكود التسليم يتبعتوا له عليه لوحدهم.')} /> : null}
      <ErrorText>{error}</ErrorText>
      <Button testID="customer-save" title={tr('احفظ')} onPress={onSave} loading={saving} />
      <Button variant="quiet" title={tr('إلغاء')} onPress={() => onForm(null)} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3] },
  sheet: { width: '100%', maxWidth: 640 },
  cardFull: { flexGrow: 1 },
  card: { ...glass.card, overflow: 'hidden' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 48, paddingHorizontal: space[4], paddingVertical: space[2], ...glass.band.info },
  name: { flex: 1, fontFamily: font.bold, fontSize: fontSize.lg, color: colors.heading },
  count: { flexDirection: 'row', alignItems: 'center' },
  cardBody: { gap: space[1], paddingHorizontal: space[4], paddingVertical: space[3] },
  phone: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.accent, fontVariant: ['tabular-nums'] },
  address: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 22, color: colors.inkSoft },
  saved: { flexDirection: 'row', alignItems: 'center', gap: space[1], flexShrink: 1 },
  links: { flexDirection: 'row', gap: space[2] },
  savedText: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.success },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], paddingHorizontal: space[4], paddingBottom: space[3] },
  act: { minWidth: 76, minHeight: 44, paddingHorizontal: space[3], alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.signTint },
  actDanger: { backgroundColor: colors.dangerBg },
  link: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.accent },
  danger: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.danger },
});
