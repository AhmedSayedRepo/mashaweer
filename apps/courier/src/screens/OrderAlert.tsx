import { ErrorText, Icon, type IconName, colors, font, fontSize, logged, radius, space } from '@mashaweer/mobile';
import { alertSeconds, areaText, formatDistanceAr, formatEgp, tr } from '@mashaweer/shared';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { orderAlert } from '../../modules/order-alert';
import type { BoardOrder } from '../lib/board';
import { CountdownRing } from './CountdownRing';
import { OrderMap } from './OrderMap';

type Props = {
  alert: { id: string; checked: boolean };
  board: BoardOrder[] | null;
  /** Returns why the order could not be taken, or null. */
  onAccept: (id: string) => Promise<string | null>;
  onClose: () => void;
};

/**
 * A new order over the whole screen, ringing until it is answered. It can show over a locked phone,
 * so it has the shop, the area it goes to and the money, and never the customer's address, name, number
 * or note. Those are on the courier's own screen once the order is accepted, behind the lock.
 *
 * A view inside the screen, not a Modal: the lock screen rule is set on the app's own window.
 */
export function OrderAlert({ alert, board, onAccept, onClose }: Props) {
  /** The order as it was when "accept" was pressed: it turns into this courier's own, with the address, before the call returns. */
  const [taking, setTaking] = useState<BoardOrder | null>(null);
  const busy = taking !== null;
  const [error, setError] = useState('');
  const found = board?.find((o) => o.id === alert.id) ?? null;
  const order = taking ?? (found?.mine ? null : found);
  const gone = alert.checked && !order;

  const leave = useCallback(() => {
    orderAlert?.hideOverLockScreen();
    onClose();
  }, [onClose]);

  const ringing = !!order && !busy && !error;
  useEffect(() => {
    if (!ringing) return;
    const ring = () => {
      orderAlert?.dismiss(alert.id);
      orderAlert?.startRinging();
    };
    if (AppState.currentState === 'active') ring();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? ring() : orderAlert?.stopRinging()));
    return () => {
      sub.remove();
      orderAlert?.stopRinging();
    };
  }, [ringing, alert.id]);

  useEffect(() => {
    if (gone) orderAlert?.dismiss(alert.id);
  }, [gone, alert.id]);

  const [left, setLeft] = useState<{ total: number; now: number } | null>(null);
  const offerUntil = order?.offer_until;
  const counting = !!order && !busy && !error;
  useEffect(() => {
    if (!counting) return;
    const total = alertSeconds(offerUntil, Date.now());
    const end = Date.now() + total * 1000;
    setLeft({ total, now: total });
    const timer = setInterval(() => {
      const now = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft({ total, now });
      if (now === 0) leave();
    }, 1000);
    return () => clearInterval(timer);
  }, [counting, offerUntil, leave]);

  async function accept() {
    setTaking(order);
    setError('');
    const problem = await onAccept(alert.id);
    if (problem) {
      setTaking(null);
      setError(problem);
      return;
    }
    // The order in hand is behind the lock: ask for it to be opened.
    await orderAlert?.unlock();
    onClose();
  }

  // Back puts the alert away, not the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) leave();
      return true;
    });
    return () => sub.remove();
  }, [busy, leave]);

  const distance = order ? formatDistanceAr(order.distance_m) : '';
  return (
    <View style={styles.over} accessibilityViewIsModal>
      <SafeAreaView style={styles.screen} testID="order-alert">
        <View style={styles.head}>
          <View style={styles.titles}>
            <Text accessibilityRole="header" style={styles.title}>{tr('أوردر جديد')}</Text>
            {order?.offer_until ? <Text style={styles.title}>{tr('ليك إنت الأول')}</Text> : null}
          </View>
          {order && left && !error ? <CountdownRing seconds={left.now} fraction={left.now / left.total} /> : null}
        </View>

        {order ? (
          <ScrollView contentContainerStyle={styles.body}>
            <View style={[styles.glass, styles.money]}>
              <Amount label={tr('التوصيل')} value={order.delivery_fee_egp} />
              {Number(order.order_value_egp) > 0 ? (
                <>
                  <View style={styles.divider} />
                  <Amount label={tr('تحصّل من العميل')} value={order.order_value_egp} />
                </>
              ) : null}
            </View>
            <View style={[styles.glass, styles.places]}>
              <Place icon="storefront" label={distance ? tr('المحل · على بعد {0}', distance) : tr('المحل')} name={order.shop_name} detail={order.shop_address} />
              <Place icon="home" label={tr('التوصيل لـ')} name={areaText(order.dropoff_address)} />
            </View>
            <View style={[styles.glass, styles.map]}>
              <OrderMap order={order} height={150} still />
            </View>
          </ScrollView>
        ) : (
          <View style={styles.empty}>
            {gone ? (
              <Text style={styles.message}>{tr('الأوردر ده مش متاح دلوقتي: يا إما طيار تاني خده، أو اتلغى، أو النت ضعيف.')}</Text>
            ) : (
              <ActivityIndicator size="large" color={colors.onSign} />
            )}
          </View>
        )}

        <View style={styles.buttons}>
          {error ? (
            <View style={styles.error}>
              <ErrorText>{error}</ErrorText>
            </View>
          ) : null}
          {order ? (
            <Pressable
              testID="alert-accept"
              accessibilityRole="button"
              accessibilityState={{ busy }}
              disabled={busy}
              onPress={logged('اقبل الأوردر', accept)}
              style={({ pressed }) => [styles.accept, pressed && { backgroundColor: '#E5F1F6' }]}
            >
              {busy ? (
                <ActivityIndicator color={WHITE_BUTTON_INK} />
              ) : (
                <>
                  <Icon name="check" size={24} color={WHITE_BUTTON_INK} />
                  <Text style={styles.acceptText}>{tr('اقبل الأوردر')}</Text>
                </>
              )}
            </Pressable>
          ) : null}
          <Pressable
            testID="alert-close"
            accessibilityRole="button"
            disabled={busy}
            onPress={logged(order ? tr('مش دلوقتي') : tr('تمام'), leave)}
            style={({ pressed }) => [styles.later, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.laterText}>{order ? tr('مش دلوقتي') : tr('تمام')}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Amount({ label, value }: { label: string; value: number }) {
  const text = formatEgp(value);
  const cut = text.lastIndexOf(' ');
  return (
    <View style={styles.amount}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
        {text.slice(0, cut)}
        <Text style={styles.currency}> {text.slice(cut + 1)}</Text>
      </Text>
    </View>
  );
}

function Place({ icon, label, name, detail }: { icon: IconName; label: string; name: string; detail?: string }) {
  return (
    <View style={styles.place}>
      <View style={styles.tile}>
        <Icon name={icon} size={24} color={colors.onSign} />
      </View>
      <View style={styles.words}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.name}>{name}</Text>
        {detail ? <Text style={styles.label}>{detail}</Text> : null}
      </View>
    </View>
  );
}

/** The accept button is white in both looks, over the petrol screen. */
const WHITE_BUTTON_INK = '#0A5677';

/** Petrol with two soft lights, under panels of frosted glass. */
const BACKGROUND = [
  'radial-gradient(circle at 12% 6%, rgba(38, 170, 194, 0.75), rgba(38, 170, 194, 0) 45%)',
  'radial-gradient(circle at 100% 52%, rgba(22, 128, 106, 0.7), rgba(22, 128, 106, 0) 42%)',
  'radial-gradient(circle at 0% 80%, rgba(33, 105, 160, 0.6), rgba(33, 105, 160, 0) 40%)',
  'linear-gradient(172deg, #0C6C8A 0%, #0A5677 35%, #074763 65%, #042A3D 100%)',
].join(', ');

const styles = StyleSheet.create({
  over: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 30, elevation: 30, backgroundColor: colors.sign, backgroundImage: BACKGROUND },
  screen: { flex: 1 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[3], paddingHorizontal: space[5], paddingTop: space[5], paddingBottom: space[2] },
  titles: { flex: 1 },
  title: { fontFamily: font.heavy, fontSize: 28, lineHeight: 42, color: colors.onSign },
  body: { paddingHorizontal: space[5], paddingVertical: space[3], gap: space[3] },
  glass: { borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.24)', backgroundColor: 'rgba(255, 255, 255, 0.11)' },
  money: { flexDirection: 'row', paddingVertical: space[4] },
  divider: { width: 1, backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  amount: { flex: 1, alignItems: 'center', paddingHorizontal: space[2] },
  label: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 24, color: 'rgba(255, 255, 255, 0.82)' },
  number: { fontFamily: font.heavy, fontSize: 34, lineHeight: 50, color: colors.onSign },
  currency: { fontFamily: font.semibold, fontSize: fontSize.md },
  places: { padding: space[4], gap: space[4] },
  place: { flexDirection: 'row', gap: space[3] },
  tile: { width: 48, height: 48, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  words: { flex: 1 },
  name: { fontFamily: font.bold, fontSize: fontSize.lg, lineHeight: 30, color: colors.onSign },
  map: { padding: space[2] },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[5] },
  message: { fontFamily: font.semibold, fontSize: fontSize.lg, lineHeight: 30, textAlign: 'center', color: colors.onSign },
  buttons: { gap: space[2], paddingHorizontal: space[5], paddingTop: space[3], paddingBottom: space[3] },
  error: { borderRadius: radius.md, padding: space[3], backgroundColor: colors.surfaceSolid },
  accept: { flexDirection: 'row', gap: space[2], minHeight: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  acceptText: { fontFamily: font.heavy, fontSize: fontSize.xl, lineHeight: 34, color: WHITE_BUTTON_INK },
  later: { minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.onSign },
});
