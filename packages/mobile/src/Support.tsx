import { PRIVACY_URL, TICKET_KIND_AR, type Tables, type TicketKind, errorMessageAr, minutesAgoAr, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { logged } from './log';
import { getSupabase } from './supabase';
import { colors, font, fontSize, radius, space } from './theme';
import { Body, Button, Columns, ErrorText, Field, Menu, MenuRow, Panel, Pill, Screen, SectionTitle, StatusNote, useShell } from './ui';
import { useHoldUpdate } from './updates';
import { useAutoRefresh, useLoad } from './useLoad';

type Ticket = Pick<Tables<'support_tickets'>, 'id' | 'kind' | 'body' | 'status' | 'reply' | 'created_at'>;

async function loadTickets(userId: string): Promise<Ticket[]> {
  const { data, error } = await getSupabase()
    .from('support_tickets')
    .select('id, kind, body, status, reply, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return data;
}

const KINDS: TicketKind[] = ['complaint', 'payment', 'app', 'other'];

/** Writing to Mashaweer, its answers, and asking for the account to be erased. */
export function SupportScreen({ onBack, orderId, orderLabel }: { onBack: () => void; orderId?: string; orderLabel?: string }) {
  const { latest: tickets, refresh } = useLoad(loadTickets);
  useAutoRefresh(refresh);
  const [kind, setKind] = useState<TicketKind>(orderId ? 'complaint' : 'other');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [erasing, setErasing] = useState(false);
  const shell = useShell();
  useHoldUpdate(body !== '' || busy);
  const askedErase = tickets?.some((t) => t.kind === 'delete_account' && t.status === 'open');

  async function send(k: TicketKind, text: string) {
    setBusy(true);
    setError('');
    setSent(false);
    const { error: err } = await getSupabase().rpc('open_ticket', { p_kind: k, p_body: text, ...(orderId && k !== 'delete_account' ? { p_order: orderId } : {}) });
    setBusy(false);
    if (err) return setError(errorMessageAr(err));
    setSent(true);
    setErasing(false);
    if (k !== 'delete_account') setBody('');
    refresh();
  }

  const write = (
    <>
      <Panel title={tr('اكتب للإدارة')}>
        {orderId ? <Body muted>{tr('بخصوص أوردر{0}', orderLabel ? `: ${orderLabel}` : '')}</Body> : null}
        <View style={styles.kinds} accessibilityRole="radiogroup">
          {KINDS.map((k) => (
            <Pressable
              key={k}
              testID={`kind-${k}`}
              accessibilityRole="radio"
              aria-checked={kind === k}
              onPress={logged(TICKET_KIND_AR[k], () => setKind(k))}
              style={[styles.kind, kind === k && styles.kindOn]}
            >
              <Text style={[styles.kindText, kind === k && { color: colors.onSign }]}>{TICKET_KIND_AR[k]}</Text>
            </Pressable>
          ))}
        </View>
        <Field
          testID="ticket-body"
          label={tr('الرسالة')}
          placeholder={tr('احكي حصل إيه')}
          value={body}
          onChangeText={(t) => {
            setBody(t);
            setSent(false);
          }}
          multiline
          maxLength={2000}
          style={styles.message}
        />
        <ErrorText>{error}</ErrorText>
        {sent ? <StatusNote testID="ticket-sent" tone="success" title={tr('وصلت للإدارة')}>{tr('الرد هيظهر هنا تحت.')}</StatusNote> : null}
        <Button testID="send-ticket" title={tr('ابعت')} onPress={() => send(kind, body)} loading={busy} disabled={!body.trim()} />
      </Panel>
    </>
  );
  const rest = (
    <>
      {tickets?.length ? <SectionTitle>{tr('رسايلك')}</SectionTitle> : null}
      {tickets?.map((t) => (
        <Panel key={t.id}>
          <View style={styles.head}>
            <Text style={styles.meta}>
              {TICKET_KIND_AR[t.kind as TicketKind] ?? t.kind} · {minutesAgoAr(t.created_at)}
            </Text>
            <Pill label={t.status === 'open' ? tr('مفتوحة') : tr('اتقفلت')} tone={t.status === 'open' ? 'warning' : 'success'} />
          </View>
          <Body>{t.body}</Body>
          {t.reply ? (
            <StatusNote tone="info" title={tr('رد الإدارة')}>
              {t.reply}
            </StatusNote>
          ) : null}
        </Panel>
      ))}

      <Menu>
        <MenuRow icon="shield-account-outline" title={tr('سياسة الخصوصية')} onPress={() => Linking.openURL(PRIVACY_URL).catch(() => setError(tr('مقدرناش نفتح الصفحة.')))} />
        {askedErase ? null : <MenuRow testID="erase-account" icon="account-remove-outline" title={tr('امسح حسابي')} tone="danger" onPress={() => setErasing(true)} />}
      </Menu>
      {askedErase ? (
        <StatusNote tone="warning" title={tr('طلب مسح الحساب وصل')}>{tr('الإدارة هتمسح حسابك وبياناتك خلال 30 يوم بالكتير. لو غيّرت رأيك ابعتلنا رسالة.')}</StatusNote>
      ) : erasing ? (
        <Panel title={tr('متأكد إنك عايز تمسح الحساب؟')}>
          <Body>{tr('هنمسح اسمك ورقمك وصورك وعملاءك المتسجّلين، ومش هتقدر تدخل تاني بالحساب ده. المسح مبيرجعش.')}</Body>
          <Button testID="erase-confirm" variant="danger" title={tr('أيوه، اطلب المسح')} onPress={() => send('delete_account', 'عايز أمسح حسابي وبياناتي.')} loading={busy} />
          <Button variant="secondary" title={tr('لأ، سيب الحساب')} onPress={() => setErasing(false)} />
        </Panel>
      ) : null}
    </>
  );
  return (
    <Screen sign={{ title: tr('المساعدة والشكاوى'), onBack }} onRefresh={refresh}>
      {shell ? <Columns firstWidth={460} first={write} second={rest} /> : <>{write}{rest}</>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  kind: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space[4], borderRadius: radius.pill, backgroundColor: colors.signTint },
  kindOn: { backgroundColor: colors.sign },
  kindText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.accent },
  message: { minHeight: 110, textAlignVertical: 'top' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
