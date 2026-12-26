import { useState } from 'react';
import { View } from 'react-native';
import { colors, space, glass } from '@mashaweer/mobile';
import { addAdmin, removeAdmin, type AdminRow } from '../lib/data';
import { formatLogTime } from '../lib/logFormat';
import { DeleteSheet } from '../ui/account';
import { AppHeader, Badge, Btn, Input, LoadError, Muted, Note, Page, Row, Section, Sheet, Spinner } from '../ui/kit';
import { tr } from '@mashaweer/shared';

/** Who can use the dashboard and the admin app. For the super admin only. */
export function AdminsScreen({ data, error, refreshing, onRefresh, onChanged }: { data: AdminRow[] | null; error?: boolean; refreshing?: boolean; onRefresh?: () => void; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<AdminRow | null>(null);
  const [done, setDone] = useState('');
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('الأدمنز')} meta={tr('مين يقدر يدخل الإدارة')} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        {done ? <Note tone="ok">{done}</Note> : null}
        {!data ? (
          error ? null : <Spinner />
        ) : (
          <>
            <Section title={tr('الأدمنز')} count={data.length}>
              {data.map((a) => (
                <Row
                  key={a.user_id}
                  title={a.full_name || tr('أدمن')}
                  badge={a.is_super ? <Badge tone="ok">{tr('سوبر أدمن')}</Badge> : null}
                  lines={[
                    `\u2066${a.email}\u2069`,
                    tr('{0}، {1}', a.last_sign_in_at ? tr('آخر دخول {0}', formatLogTime(a.last_sign_in_at)) : tr('لسه ما دخلش'), a.two_step ? tr('الدخول بخطوتين شغّال') : tr('من غير دخول بخطوتين')),
                  ]}
                  actions={a.is_super ? null : <Btn small variant="quiet" title={tr('شيله')} onPress={() => setRemoving(a)} />}
                />
              ))}
            </Section>
            <View style={{ gap: space[2] }}>
              <Btn icon="person-add-outline" title={tr('ضيف أدمن')} onPress={() => setAdding(true)} />
              <Muted>{tr('الأدمن الجديد يقدر يعمل كل حاجة في اللوحة والتطبيق، ما عدا إضافة أو شيل أدمنز.')}</Muted>
            </View>
          </>
        )}
      </Page>
      {adding ? (
        <AddSheet
          onClose={() => setAdding(false)}
          onDone={(text) => {
            setDone(text);
            onChanged();
          }}
        />
      ) : null}
      {removing ? (
        <DeleteSheet
          title={tr('تشيل {0}؟', removing.full_name || removing.email)}
          lines={tr('مش هيقدر يدخل لوحة الإدارة ولا تطبيق الأدمن. اللي عمله بيفضل في السجل.')}
          yes={tr('أيوه، شيله')}
          icon="person-remove-outline"
          run={() => removeAdmin(removing.user_id)}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setDone(tr('اتشال.'));
            onChanged();
          }}
        />
      ) : null}
    </View>
  );
}

function AddSheet({ onClose, onDone }: { onClose: () => void; onDone: (text: string) => void }) {
  const [a, setA] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof a) => (v: string) => setA((x) => ({ ...x, [k]: v }));

  async function save() {
    setBusy(true);
    setError('');
    const added = await addAdmin({ ...a, email: a.email.trim() });
    setBusy(false);
    if ('error' in added) return setError(added.error);
    onDone(added.done);
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={tr('أدمن جديد')}>
      <Input label={tr('الاسم')} value={a.name} onChange={set('name')} />
      <Input label={tr('الإيميل')} value={a.email} onChange={set('email')} keyboardType="email-address" max={120} />
      <Input label={tr('كلمة سر مؤقتة')} hint={tr('8 حروف أو أكتر. بتوصله على الإيميل لو ميل الإرسال متظبط، ويغيّرها من «الأمان».')} value={a.password} onChange={set('password')} secure max={72} />
      {error ? <Note tone="bad">{error}</Note> : null}
      <Btn grow icon="checkmark" title={tr('ضيف الأدمن')} busy={busy} onPress={save} />
    </Sheet>
  );
}
