import { space } from '@mashaweer/mobile';
import { normalizeEgyptPhone, toLocalEgyptPhone, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { joinOwnShop, leaveOwnShop, type ShopDetail } from '../lib/data';
import { Btn, Input, Muted, Note, Section } from './kit';

/** The super admin's own place in a shop: add their shop-app number, or take it off. */
export function OwnShop({ shop, own, onChanged }: { shop: string; own: NonNullable<ShopDetail['own']>; onChanged: () => void }) {
  const [phone, setPhone] = useState(own.row ? toLocalEgyptPhone(own.row.phone) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const here = own.row?.shop_id === shop;

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setError('');
    const failed = await action();
    setBusy(false);
    if (failed) setError(failed);
    else onChanged();
  }

  function join() {
    const number = normalizeEgyptPhone(phone);
    if (!number) return setError(tr('اكتب رقم موبايل مصري صح.'));
    void run(() => joinOwnShop(shop, number));
  }

  return (
    <Section title={tr('دخولك على المحل')} hint={tr('تطلب طيارين وتشوف الأوردرات والعملاء من تطبيق المحل، زي أي موظف. الفلوس والموظفين لصاحب المحل بس.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        {here && own.row ? (
          <Note tone="ok">
            {own.row.joined
              ? tr('إنت في المحل ده برقم {0}.', `\u2066${toLocalEgyptPhone(own.row.phone)}\u2069`)
              : tr('اتضفت برقم {0}. ادخل تطبيق المحل بيه ووافق.', `\u2066${toLocalEgyptPhone(own.row.phone)}\u2069`)}
          </Note>
        ) : (
          <>
            {own.row ? <Muted>{tr('إنت دلوقتي في «{0}»، ولما تضيف نفسك هنا هتخرج منه.', own.row.shop_name)}</Muted> : null}
            <Input label={tr('رقمك في تطبيق المحل')} value={phone} onChange={setPhone} keyboardType="phone-pad" />
          </>
        )}
        {error ? <Note tone="bad">{error}</Note> : null}
        {here ? (
          <Btn variant="danger" icon="person-remove-outline" title={tr('شيل نفسي')} busy={busy} onPress={() => void run(() => leaveOwnShop(shop))} />
        ) : (
          <Btn icon="person-add-outline" title={tr('ضيف نفسي')} busy={busy} onPress={join} />
        )}
      </View>
    </Section>
  );
}
