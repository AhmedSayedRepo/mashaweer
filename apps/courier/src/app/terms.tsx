import { Button, ErrorText, Loading, Panel, Screen, StatusNote, getSupabase, useLoad } from '@mashaweer/mobile';
import { errorMessageAr, tr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { TermsList } from '../screens/TermsList';
import { loadTerms } from '../lib/terms';

/** The terms, to read at any time, and to agree to before the first shift. */
export default function Terms() {
  const { latest: terms, refresh } = useLoad(loadTerms);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function accept() {
    setBusy(true);
    setError('');
    const { error: err } = await getSupabase().rpc('accept_courier_terms', { p_cut: terms!.cut });
    setBusy(false);
    if (!err) return router.back();
    setError(errorMessageAr(err));
    refresh();
  }

  return (
    <Screen sign={{ title: tr('مشاوير'), sub: tr('للطيارين'), onBack: () => router.back() }}>
      {terms ? (
        <>
          <Panel title={tr('الشروط والأحكام')}>
            <TermsList cut={terms.cut} minutes={terms.minutes} />
          </Panel>
          <ErrorText>{error}</ErrorText>
          {terms.accepted ? (
            <StatusNote testID="terms-accepted" tone="success" title={tr('إنت موافق على الشروط دي')} />
          ) : (
            <Button testID="accept-terms" title={tr('موافق على الشروط')} onPress={accept} loading={busy} />
          )}
        </>
      ) : terms === null ? (
        <ErrorText>{tr('مقدرناش نفتح الشروط. اتأكد من النت وجرّب تاني.')}</ErrorText>
      ) : (
        <Loading />
      )}
    </Screen>
  );
}
