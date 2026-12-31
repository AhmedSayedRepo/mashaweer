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

  // Read here, not in the handler: the React compiler reads what a handler reads while drawing, and before
  // they are loaded there are no terms to read.
  const cut = terms?.cut;
  const minutes = terms?.minutes;
  async function accept() {
    if (cut === undefined || minutes === undefined) return;
    setBusy(true);
    setError('');
    const { error: err } = await getSupabase().rpc('accept_courier_terms', { p_cut: cut, p_minutes: minutes });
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
