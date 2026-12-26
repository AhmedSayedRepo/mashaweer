import { getSupabase, logError, useHoldUpdate } from '@mashaweer/mobile';
import { type ImportedCustomer, errorMessageAr, isLoginEmail, normalizeEgyptPhone, parseCustomersCsv, tr } from '@mashaweer/shared';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router, useFocusEffect } from 'expo-router';
import { useState } from 'react';
import { useCustomers } from '../../lib/customers';
import { CustomerBook, type CustomerForm } from '../../screens/CustomerBook';

const CHUNK = 1000;

export default function Customers() {
  const { customers, refresh } = useCustomers();
  const [rows, setRows] = useState<ImportedCustomer[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [form, setForm] = useState<CustomerForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useHoldUpdate(!!form || !!rows || importing || !!deleting);
  // A new order can add a customer while this tab is in the background.
  useFocusEffect(refresh);

  async function pickFile() {
    setError('');
    setImported(null);
    const res = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', 'application/csv'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    if (/\.xlsx?$/i.test(asset.name)) return setError(tr('ده ملف Excel. افتحه واحفظه بصيغة CSV (Save as → CSV) وجرّب تاني.'));
    try {
      const text = await new File(asset.uri).text();
      const parsed = parseCustomersCsv(text);
      setRows(parsed.customers);
      setSkipped(parsed.skipped);
    } catch (e) {
      logError('error.read_file', e, undefined, 'warn');
      setError(tr('مقدرناش نقرا الملف ده.'));
    }
  }

  async function confirmImport() {
    if (!rows) return;
    setImporting(true);
    setError('');
    let saved = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { data, error: err } = await getSupabase().rpc('import_shop_customers', { p_rows: rows.slice(i, i + CHUNK) });
      if (err) {
        setError(errorMessageAr(err));
        break;
      }
      saved += data ?? 0;
    }
    setImporting(false);
    setImported(saved);
    setRows(null);
    refresh();
  }

  async function remove(id: string) {
    setDeleting(id);
    const { error: err } = await getSupabase().rpc('delete_shop_customer', { p_customer: id });
    setDeleting(null);
    if (err) setError(errorMessageAr(err));
    refresh();
  }

  async function save() {
    if (!form) return;
    const phone = normalizeEgyptPhone(form.phone);
    if (!phone) return setError(tr('اكتب رقم موبايل مصري صح.'));
    const email = form.email.trim();
    if (email && !isLoginEmail(email)) return setError(tr('اكتب الإيميل صح.'));
    setSaving(true);
    setError('');
    const { error: err } = await getSupabase().rpc('save_shop_customer', { p_customer: form.id as string, p_phone: phone, p_name: form.name, p_address: form.address, p_email: email });
    setSaving(false);
    if (err) return setError(errorMessageAr(err));
    setForm(null);
    refresh();
  }

  return (
    <CustomerBook
      form={form}
      onForm={(f) => {
        setError('');
        setForm(f);
      }}
      onSave={save}
      saving={saving}
      customers={customers}
      onPickFile={pickFile}
      preview={rows ? { count: rows.length, skipped } : null}
      onConfirmImport={confirmImport}
      onCancelImport={() => setRows(null)}
      importing={importing}
      imported={imported}
      onDelete={(c) => remove(c.id)}
      onOrders={(c) => router.navigate({ pathname: '/orders', params: { phone: c.phone, day: '', at: String(Date.now()) } })}
      deleting={deleting}
      error={error}
    />
  );
}
