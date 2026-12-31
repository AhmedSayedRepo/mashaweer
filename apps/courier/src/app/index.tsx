import { Button, Loading, Screen, StatusNote, askSheet, callPhone, getSupabase, noteWorking, openDirections, signOut, useAuth, useHoldUpdate, useMyProfile, usePush } from '@mashaweer/mobile';
import { cairoToday, freeUntil, type PayMethod, errorMessageAr, shiftHoldAr, tr } from '@mashaweer/shared';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { type BoardOrder, useCourierBoard } from '../lib/board';
import { type OrderPayment, useCourierCash, useLateCuts, useOrderPayments } from '../lib/cash';
import { noteUnpaidStart, useDayPass, useDaySummary, useMyRating } from '../lib/day';
import { useCourierFee } from '../lib/fee';
import { type TrackingMode, canTrackMore, startTracking, stopTracking } from '../lib/tracking';
import { type DocKind, type DocSource, pickAndUploadDoc } from '../lib/docs';
import { useOrderAlert } from '../lib/useOrderAlert';
import { photographReceipt, photographTransfer } from '../lib/receipt';
import { READING, type ReceiptNote, fillFromReceipt } from '../lib/receipt-fill';
import { openPickupMap } from '../lib/pickup';
import { loadTerms } from '../lib/terms';
import { CourierDocs } from '../screens/CourierDocs';
import { CourierHome } from '../screens/CourierHome';
import { CourierWork, NamePrompt, PUSH_WHY } from '../screens/CourierWork';
import { OrderAlert } from '../screens/OrderAlert';
import { type MyCourier, useMyCourier } from '../useMyCourier';

export default function Home() {
  const { profile, loading: profileLoading } = useMyProfile();
  const { courier, loading, refresh } = useMyCourier();

  if (profileLoading || loading) return <Loading />;

  if (profile && profile.role !== 'courier') {
    return (
      <Screen sign={{ title: tr('مشاوير'), sub: tr('للطيارين') }}>
        <StatusNote tone="danger" title={tr('انت مش متسجل بالرقم ده على تطبيق الطيار')}>{tr('ادخل برقم تاني، أو كلّم إدارة مشاوير.')}</StatusNote>
        <Button title={tr('خروج')} onPress={signOut} />
      </Screen>
    );
  }

  if (!courier) return <Redirect href="/register" />;
  return <CourierScreen courier={courier} refresh={refresh} />;
}

function CourierScreen({ courier, refresh }: { courier: MyCourier; refresh: () => void }) {
  const { session } = useAuth();
  const approved = courier.status === 'approved';
  const [onShift, setOnShift] = useState(courier.is_available);
  // The admin can end the shift from the dashboard.
  useEffect(() => setOnShift(courier.is_available), [courier.is_available]);
  const [tracking, setTracking] = useState<TrackingMode | null>(null);
  const [shiftBusy, setShiftBusy] = useState(false);
  const [busyOrder, setBusyOrder] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [docBusy, setDocBusy] = useState<DocKind | null>(null);
  const [docError, setDocError] = useState('');
  const { items: board, reload } = useCourierBoard(approved);
  const hasActive = (board ?? []).some((o) => o.mine);
  const day = useDaySummary(approved, board);
  const rating = useMyRating();
  const paid = useDayPass();
  const { fee, reload: reloadFee } = useCourierFee(approved);
  // A fee confirmed by Relay or the admin starts the shift from the server: read it as soon as we hear.
  useEffect(() => {
    if (fee?.paid) refresh();
  }, [fee?.paid, refresh]);
  const { items: cash, reload: reloadCash } = useCourierCash(approved);
  const { items: cuts, reload: reloadCuts } = useLateCuts(approved);
  const { items: payments, reload: reloadPayments } = useOrderPayments(approved, hasActive);
  const [choosing, setChoosing] = useState<{ id: string; method: PayMethod } | null>(null);
  const [payError, setPayError] = useState<{ id: string; text: string } | null>(null);
  const [transferBusy, setTransferBusy] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<{ id: string; text: string } | null>(null);
  const [codeError, setCodeError] = useState<{ id: string; text: string } | null>(null);
  const [receiptBusy, setReceiptBusy] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<{ id: string; text: string } | null>(null);
  // How each order's receipt is being read. It goes on while the courier does other things.
  const [receiptNotes, setReceiptNotes] = useState<Record<string, ReceiptNote>>({});
  // Once everything was handed over, the refusal to end the shift is no longer true.
  const held = shiftHoldAr((board ?? []).filter((o) => o.mine).length, cash ?? []) !== '';
  useEffect(() => {
    if (!held) setError('');
  }, [held]);
  // On shift the location is being sent; a restart waits for the end of it.
  useHoldUpdate(!!docBusy || (approved && (onShift || hasActive || board === null)));

  // Track while on shift or while carrying an order; register for push once approved.
  const shouldTrack = approved && (onShift || hasActive);
  useEffect(() => {
    if (!shouldTrack) {
      stopTracking();
      return;
    }
    let live = true;
    startTracking(hasActive).then((mode) => live && setTracking(mode));
    return () => {
      live = false;
    };
  }, [shouldTrack, hasActive]);

  // Known on the phone too, so that no network doesn't cover the order in hand (AutoLogout).
  const userId = session?.user.id;
  const boardLoaded = board !== null;
  useEffect(() => {
    if (userId && boardLoaded) void noteWorking(userId, shouldTrack);
  }, [userId, boardLoaded, shouldTrack]);

  // Back from the phone's settings with more allowed: use it at once.
  useEffect(() => {
    if (!shouldTrack) return;
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'active' && (await canTrackMore(tracking).catch(() => false))) setTracking(await startTracking(hasActive));
    });
    return () => sub.remove();
  }, [shouldTrack, hasActive, tracking]);

  usePush(approved, PUSH_WHY);

  // With an order in hand a new one is an ordinary notification: it mustn't cover the delivery.
  const { alert, close: closeAlert } = useOrderAlert(board, reload, approved && onShift && !hasActive);
  // The alert is drawn on this screen: whatever was opened over it makes way.
  const alerting = !!alert;
  useEffect(() => {
    if (alerting && router.canDismiss()) router.dismissAll();
  }, [alerting]);
  // A shift left open overnight has no fees for the new day.
  useEffect(() => {
    if (onShift && paid === false) void noteUnpaidStart();
  }, [onShift, paid]);

  async function toggleShift() {
    setShiftBusy(true);
    setError('');
    // No shift before the terms are agreed to: the admin adds some couriers, who never saw them.
    if (!onShift) {
      const terms = await loadTerms();
      if (terms && !terms.accepted) {
        setShiftBusy(false);
        router.push('/terms');
        return;
      }
    }
    const { data, error: err } = await getSupabase().rpc('set_courier_availability', { p_available: !onShift });
    setShiftBusy(false);
    if (err) {
      if (err.message === 'day_pass_required') void noteUnpaidStart();
      setError(errorMessageAr(err));
      reload();
      reloadCash();
      return;
    }
    setOnShift(data.is_available);
    refresh();
    reload();
  }

  /** Returns why the order could not be taken, or null. */
  async function accept(id: string) {
    // Before the call: the board can show the order as this courier's before the call returns.
    openPickupMap(id);
    setBusyOrder(id);
    setError('');
    const { error: err } = await getSupabase().rpc('accept_order', { p_order: id });
    setBusyOrder(null);
    const problem = err ? errorMessageAr(err) : null;
    if (problem) setError(problem);
    reload();
    return problem;
  }

  /** Picks up or hands over one order after another, and reads the board once at the end. */
  async function advanceAll(steps: [BoardOrder, string?][]) {
    setBusyOrder(steps[0]![0].id);
    setError('');
    setCodeError(null);
    for (const [o, code] of steps) {
      const { data, error: err } =
        code !== undefined
          ? await getSupabase().rpc('deliver_order', { p_order: o.id, p_code: code })
          : await getSupabase().rpc('advance_order', { p_order: o.id, p_status: o.status === 'accepted' ? 'picked_up' : 'delivered' });
      if (data === 'wrong') setCodeError({ id: o.id, text: tr('الكود غلط. اسأل العميل عليه تاني.') });
      if (data === 'locked') setCodeError({ id: o.id, text: tr('الكود اتكتب غلط 5 مرات. كلّم الإدارة تقفل الأوردر من عندها.') });
      if (err) setError(errorMessageAr(err));
    }
    setBusyOrder(null);
    reload();
    reloadCash();
    reloadCuts();
  }

  async function photograph(id: string) {
    setReceiptBusy(id);
    setReceiptError(null);
    const order = board?.find((o) => o.id === id);
    const note = (next: ReceiptNote | null) =>
      setReceiptNotes((all) => {
        const rest = Object.fromEntries(Object.entries(all).filter(([key]) => key !== id));
        return next ? { ...rest, [id]: next } : rest;
      });
    const read = (photo: string) => {
      if (!order) return;
      note(READING);
      void fillFromReceipt(order, photo).then((next) => {
        note(next);
        void reload();
      });
    };
    const err = await photographReceipt(id, read).catch(() => tr('الكاميرا ما فتحتش. جرّب تاني.'));
    // Known before the button changes, so the first photo isn't asked for twice.
    await reload();
    setReceiptBusy(null);
    if (err) setReceiptError({ id, text: err });
  }

  async function choosePayment(p: OrderPayment, method: PayMethod) {
    if (method === p.paid_by) return;
    if (method === 'cash' && p.transfer_state) {
      const sure = await askSheet({ icon: 'cash', title: tr('العميل دفع كاش؟'), lines: [tr('صورة التحويل اللي بعتّها هتتلغي، والمبلغ هيتحسب عليك لحد ما تسلّمه للمحل.')], ok: tr('أيوه، دفع كاش'), later: tr('لأ') });
      if (!sure) return;
    }
    setChoosing({ id: p.order_id, method });
    setPayError(null);
    const { error: err } = await getSupabase().rpc('set_order_payment', { p_order: p.order_id, p_method: method });
    await reloadPayments();
    setChoosing(null);
    if (err) setPayError({ id: p.order_id, text: errorMessageAr(err) });
  }

  async function sendTransfer(id: string, together?: boolean) {
    setTransferBusy(id);
    setTransferError(null);
    const err = await photographTransfer(id, together).catch(() => tr('الكاميرا ما فتحتش. جرّب تاني.'));
    await Promise.all([reloadPayments(), reloadCash()]);
    setTransferBusy(null);
    if (err) setTransferError({ id, text: err });
  }

  async function saveName(name: string) {
    const { error: err } = await getSupabase().from('profiles').update({ full_name: name }).eq('id', session!.user.id);
    if (err) return errorMessageAr(err);
    refresh();
    return null;
  }

  async function uploadDoc(kind: DocKind, source: DocSource) {
    setDocBusy(kind);
    setDocError('');
    const err = await pickAndUploadDoc(kind, source);
    setDocBusy(null);
    if (err) setDocError(err);
    else refresh();
  }

  async function leave() {
    if (onShift) {
      setError('');
      const { error: err } = await getSupabase().rpc('set_courier_availability', { p_available: false });
      // Signing out ends the shift too, so it waits for the same things. No network doesn't stop it.
      if (err?.message === 'shift_has_orders' || err?.message === 'shift_has_cash') {
        setError(errorMessageAr(err));
        reload();
        reloadCash();
        return;
      }
    }
    await stopTracking();
    await signOut();
  }

  return (
    <View style={{ flex: 1 }}>
      <CourierHome
        courier={courier}
        onRefresh={() => {
          refresh();
          reloadCash();
          reloadCuts();
          reloadFee();
          return reload();
        }}
        onSignOut={leave}
        onSupport={() => router.push('/support')}
        onTerms={() => router.push('/terms')}
        namePrompt={courier.profile?.full_name?.trim() ? null : <NamePrompt onSave={saveName} />}
        docs={
          <CourierDocs
            uploaded={{ national_id: !!courier.national_id_path, license: !!courier.license_path }}
            busy={docBusy}
            error={docError}
            onPick={uploadDoc}
          />
        }
        work={
          <CourierWork
            onShift={onShift}
            tracking={tracking}
            shiftBusy={shiftBusy}
            onToggleShift={toggleShift}
            onAllowLocation={() => startTracking(hasActive, true).then(setTracking)}
            error={error}
            board={board}
            day={day}
            busyOrder={busyOrder}
            onAccept={accept}
            onAdvance={advanceAll}
            codeError={codeError}
            receiptBusy={receiptBusy}
            receiptError={receiptError}
            onReceipt={photograph}
            receiptNotes={receiptNotes}
            cash={cash ?? []}
            cuts={cuts ?? []}
            payments={payments ?? []}
            choosing={choosing}
            payError={payError}
            onChoosePayment={choosePayment}
            transferBusy={transferBusy}
            transferError={transferError}
            onTransfer={sendTransfer}
            rating={rating}
            unpaid={paid === false}
            fee={fee}
            freeUntil={freeUntil(courier.free_until, cairoToday(), courier.campaign)}
            onPayFee={() => {
              void noteUnpaidStart();
              router.push('/pay');
            }}
            onCall={callPhone}
            onDirections={openDirections}
          />
        }
      />
      {alert ? <OrderAlert key={alert.id} alert={alert} board={board} onAccept={accept} onClose={closeAlert} /> : null}
    </View>
  );
}
