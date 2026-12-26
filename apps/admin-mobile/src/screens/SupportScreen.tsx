import { colors, font, fontSize, space, glass } from '@mashaweer/mobile';
import { minutesAgoAr, TICKET_KIND_AR, type TicketKind, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { answerTicket, type Network, type Ticket } from '../lib/data';
import { DeleteSheet, eraseProps } from '../ui/account';
import { AppHeader, Badge, Btn, Empty, Input, kit, LoadError, Note, Page, PhoneLink, Section, Spinner } from '../ui/kit';

/** What shops and couriers wrote to Mashaweer: open ones first, oldest on top. */
export function SupportScreen({
  net,
  tickets,
  now,
  error,
  refreshing,
  onRefresh,
  onChanged,
  onOpenShop,
  onOpenCourier,
}: {
  net: Network;
  tickets: Ticket[] | null;
  now: number;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onChanged: () => void;
  onOpenShop: (id: string) => void;
  onOpenCourier: (id: string) => void;
}) {
  const [erasing, setErasing] = useState<{ id: string; name: string } | null>(null);
  const open = (tickets ?? []).filter((t) => t.status === 'open').reverse();
  const closed = (tickets ?? []).filter((t) => t.status !== 'open');

  const who = (t: Ticket) => {
    const shop = net.shops.find((s) => s.owner_id === t.user_id || s.id === net.employees.get(t.user_id));
    if (shop) return { name: shop.owner_id === t.user_id ? shop.name : tr('موظف في {0}', shop.name), go: () => onOpenShop(shop.id) };
    const name = t.profiles?.full_name || tr('من غير اسم');
    return { name, go: net.couriers.some((c) => c.id === t.user_id) ? () => onOpenCourier(t.user_id) : undefined };
  };

  const item = (t: Ticket) => {
    const { name, go } = who(t);
    const courier = t.orders?.couriers?.profiles?.full_name;
    return (
      <View key={t.id} testID="ticket" style={s.ticket}>
        <View style={kit.inline}>
          <Badge tone={t.kind === 'complaint' || t.kind === 'delete_account' ? 'warn' : 'none'}>{TICKET_KIND_AR[t.kind as TicketKind] ?? t.kind}</Badge>
          <Text style={s.who}>{name}</Text>
          <Text style={s.time}>{minutesAgoAr(t.created_at, now)}</Text>
        </View>
        <Text style={s.body}>{t.body}</Text>
        {t.orders ? <Text style={s.about}>{tr('بخصوص أوردر {0} لـ {1}{2}', t.orders.shops?.name ?? '', t.orders.dropoff_address, courier ? tr('، مع الطيار {0}', courier) : '')}</Text> : null}
        {t.reply ? <Note tone="info">{tr('ردّك: {0}', t.reply)}</Note> : null}
        <View style={kit.inline}>
          <PhoneLink value={t.profiles?.phone} />
          {go ? <Btn small variant="quiet" icon="person-outline" title={tr('افتح الحساب')} onPress={go} /> : null}
        </View>
        {t.status === 'open' ? <Answer id={t.id} onDone={onChanged} /> : null}
        {t.status === 'open' && t.kind === 'delete_account' ? (
          <Btn variant="danger" icon="trash-outline" title={tr('امسح الحساب نهائيًا')} onPress={() => setErasing({ id: t.user_id, name })} />
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('الشكاوى والدعم')} meta={!tickets ? undefined : open.length ? tr('{0} مستنيين رد', open.length) : tr('مفيش حاجة مستنية رد')} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        {!tickets ? (
          error ? null : <Spinner />
        ) : (
          <>
            <Section title={tr('مفتوحة')} count={open.length}>
              {open.length ? open.map(item) : <Empty title={tr('مفيش رسايل مستنية')}>{tr('لما محل أو طيار يبعت شكوى أو سؤال من التطبيق هيظهر هنا.')}</Empty>}
            </Section>
            {closed.length ? (
              <Section title={tr('اتقفلت')} count={closed.length}>
                {closed.map(item)}
              </Section>
            ) : null}
          </>
        )}
      </Page>
      {erasing ? <DeleteSheet {...eraseProps(erasing.id, erasing.name)} onClose={() => setErasing(null)} onDone={onChanged} /> : null}
    </View>
  );
}

function Answer({ id, onDone }: { id: string; onDone: () => void }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState<boolean | null>(null);
  const [result, setResult] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);

  async function send(close: boolean) {
    setBusy(close);
    setResult(null);
    const error = await answerTicket(id, reply, close);
    setBusy(null);
    if (error) return setResult({ tone: 'bad', text: error });
    setReply('');
    setResult({ tone: 'ok', text: tr('الرد اتبعت.') });
    onDone();
  }

  return (
    <View style={{ gap: space[2] }}>
      <Input label={tr('الرد')} value={reply} onChange={setReply} multiline max={2000} placeholder={tr('هيظهرله في التطبيق ويوصله إشعار')} />
      {result ? <Note tone={result.tone}>{result.text}</Note> : null}
      <View style={kit.inline}>
        <Btn small grow title={tr('ابعت واقفل')} busy={busy === true} disabled={busy !== null} onPress={() => send(true)} />
        <Btn small grow variant="quiet" title={tr('ابعت وسيبها مفتوحة')} busy={busy === false} disabled={busy !== null} onPress={() => send(false)} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  ticket: { paddingHorizontal: space[4], paddingVertical: space[3], borderTopWidth: 1, borderTopColor: colors.line, gap: space[2] },
  who: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink, flexShrink: 1 },
  time: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  body: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 24, color: colors.ink },
  about: { fontFamily: font.regular, fontSize: fontSize.sm, lineHeight: 20, color: colors.muted },
});
