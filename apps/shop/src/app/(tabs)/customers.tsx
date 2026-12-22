import { getSupabase, logError, useHoldUpdate } from '@mashaweer/mobile';
import { type ImportedCustomer, errorMessageAr, parseCustomersCsv } from '@mashaweer/shared';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import { useState } from 'react';
import { useCustomers } from '../../lib/customers';
import { CustomerBook } from '../../screens/CustomerBook';

const CHUNK = 1000;

export default function Customers() {
  const { customers, refresh } = useCustomers();
  const [rows, setRows] = useState<ImportedCustomer[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState('');

  useHoldUpdate(!!rows || importing || !!deleting);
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
    if (/\.xlsx?$/i.test(asset.name)) return setError('ده ملف Excel. افتحه واحفظه بصيغة CSV (Save as → CSV) وجرّب تاني.');
    try {
      const text = await new File(asset.uri).text();
      const parsed = parseCustomersCsv(text);
      setRows(parsed.customers);
      setSkipped(parsed.skipped);
    } catch (e) {
      logError('error.read_file', e, undefined, 'warn');
      setError('مقدرناش نقرا الملف ده.');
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

  return (
    <CustomerBook
      customers={customers}
      onPickFile={pickFile}
      preview={rows ? { count: rows.length, skipped } : null}
      onConfirmImport={confirmImport}
      onCancelImport={() => setRows(null)}
      importing={importing}
      imported={imported}
      onDelete={(c) => remove(c.id)}
      deleting={deleting}
      error={error}
    />
  );
}
