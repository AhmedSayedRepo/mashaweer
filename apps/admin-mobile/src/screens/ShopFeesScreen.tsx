import { colors, space, glass } from '@mashaweer/mobile';
import { formatEgp, subscriptionPlanAr, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { type ShopFeesData, type ShopWithFee, amountOf, saveShopPayTo, setShopFee } from '../lib/fees';
import { AppHeader, Badge, Btn, Input, LoadError, Muted, Note, Page, Row, Section, Segmented, Sheet, Spinner } from '../ui/kit';

/** Each shop's own monthly amount, and the number shops send it to. */
export function ShopFeesScreen({
  data,
  error,
  refreshing,
  onRefresh,
  onChanged,
  onBack,
}: {
  data: ShopFeesData | null;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onChanged: () => void;
  onBack?: () => void;
}) {
  const [editing, setEditing] = useState<ShopWithFee | null>(null);
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('اشتراكات المحلات')} meta={tr('المبلغ الشهري لكل محل')} onBack={onBack} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        {!data ? (
          error ? null : <Spinner />
        ) : (
          <>
            <Section title={tr('المحلات')} count={data.shops.length} hint={tr('محل من غير مبلغ مش بيظهر له زرار الدفع.')}>
              {data.shops.map((s) => (
                <Row
                  key={s.id}
                  testID={`shop-fee-${s.id}`}
                  title={s.name}
                  badge={s.fee ? <Badge tone="ok">{formatEgp(Number(s.fee.amount_egp))}</Badge> : <Badge tone="warn">{tr('حط مبلغ')}</Badge>}
                  lines={[s.fee ? subscriptionPlanAr(s.fee.with_relay) : tr('لسه من غير مبلغ')]}
                  onPress={() => setEditing(s)}
                />
              ))}
            </Section>
            {data.canSetNumber ? <ShopPayTo key={`${data.number}|${data.link}`} number={data.number} link={data.link} onSaved={onChanged} /> : null}
          </>
        )}
      </Page>
      {editing ? <ShopFeeSheet key={editing.id} shop={editing} onClose={() => setEditing(null)} onSaved={onChanged} /> : null}
    </View>
  );
}

function ShopFeeSheet({ shop, onClose, onSaved }: { shop: ShopWithFee; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(shop.fee ? String(Number(shop.fee.amount_egp)) : '');
  const [plan, setPlan] = useState<'alone' | 'relay'>(shop.fee?.with_relay ? 'relay' : 'alone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(value: number | null) {
    setBusy(true);
    setError('');
    const err = await setShopFee(shop.id, value, plan === 'relay');
    setBusy(false);
    if (err) return setError(err);
    onSaved();
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={tr('اشتراك {0}', shop.name)}>
      <Input label={tr('المبلغ كل شهر (جنيه)')} value={amount} onChange={setAmount} keyboardType="decimal-pad" max={9} />
      <Segmented
        value={plan}
        onChange={setPlan}
        options={[
          { value: 'alone', label: tr('مشاوير') },
          { value: 'relay', label: tr('مشاوير مع Relay') },
        ]}
      />
      <Muted>{tr('المبلغ الجديد بيتحسب من التحويل اللي بعده.')}</Muted>
      {error ? <Note tone="bad">{error}</Note> : null}
      <Btn testID="save-shop-fee" title={tr('حفظ')} busy={busy} onPress={() => void save(amountOf(amount))} />
      {shop.fee ? <Btn title={tr('شيل المبلغ')} variant="danger" disabled={busy} onPress={() => void save(null)} /> : null}
    </Sheet>
  );
}

function ShopPayTo({ number, link, onSaved }: { number: string; link: string; onSaved: () => void }) {
  const [to, setTo] = useState(number);
  const [url, setUrl] = useState(link);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);

  async function save() {
    setBusy(true);
    setResult(null);
    const err = await saveShopPayTo(to, url);
    setBusy(false);
    setResult(err ? { tone: 'bad', text: err } : { tone: 'ok', text: tr('اتحفظ.') });
    if (!err) onSaved();
  }

  return (
    <Section title={tr('المحلات تحوّل على إيه')} hint={tr('رسايل البنك بتاعة الحساب ده لازم توصل لموبايل Relay.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label={tr('رقم المحفظة أو إنستا باي')} value={to} onChange={setTo} max={60} />
        <Input label={tr('لينك الدفع من إنستا باي (لو عندك)')} value={url} onChange={setUrl} max={300} placeholder="https://" />
        {result ? <Note tone={result.tone}>{result.text}</Note> : null}
        <Btn title={tr('احفظ الرقم')} busy={busy} onPress={save} />
      </View>
    </Section>
  );
}
