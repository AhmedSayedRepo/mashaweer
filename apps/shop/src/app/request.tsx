import { askSheet, getSupabase, logEvent, useCustomerMessages, useHoldUpdate, useLoad } from '@mashaweer/mobile';
import {
  type CustomerFill,
  type Located,
  MAP_HOME,
  type PlaceMatch,
  type ReceiptCustomer,
  applyPlace,
  errorMessageAr,
  fillFromCustomer,
  hasBlocks,
  isLoginEmail,
  normalizeEgyptPhone,
  locateAddress,
  parseLatLng,
  parseMoney,
  searchCustomers,
  suggestPlaces,
  toLocalEgyptPhone, tr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useCustomerLocation } from '../lib/customer-location';
import { type Customer, useCustomers } from '../lib/customers';
import { describePoint, usePlaces } from '../lib/places';
import { useReceiptReader } from '../lib/receipt-reader';
import { CustomerSuggestions } from '../screens/CustomerSuggestions';
import type { Point } from '../screens/maps';
import { PlaceSuggestions } from '../screens/PlaceSuggestions';
import { ReceiptReader } from '../screens/ReceiptReader';
import { RequestCourier, type RequestForm } from '../screens/RequestCourier';

async function loadShopPoint(): Promise<Point | null> {
  const { data } = await getSupabase().rpc('my_shop_location');
  const row = data?.[0];
  return row?.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng } : null;
}

const EMPTY: RequestForm = { address: '', customerPhone: '', customerName: '', customerEmail: '', fee: '', orderValue: '', location: '', note: '' };

/** What the form suggested before the fee came from the settings. */
const OLD_FEE = '25';

type FeeQuote = { fee: number; how: string };

/** Nobody chose this from a list, so it waits until the shop stops writing. */
const SETTLED_MS = 700;
const spot = (p: Point | null) => (p ? `${p.lat},${p.lng}` : '');

const NO_PLACE = tr('اكتب عنوان التوصيل، أو حط مكان العميل على الخريطة.');

/** A uuid for one order: it only has to differ from the shop's other ones. */
const newRequestRef = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

export default function Request() {
  useHoldUpdate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState<Point | null>(null);
  const { data: shop } = useLoad(loadShopPoint);
  const messages = useCustomerMessages();
  const { customers } = useCustomers();
  // Suggest from whichever of phone/name the shop is typing; stop once a saved customer is picked.
  const [query, setQuery] = useState('');
  const [typing, setTyping] = useState<'phone' | 'name'>('phone');
  const [picked, setPicked] = useState<string | null>(null);
  const matches = customers && !picked ? searchCustomers(customers, query) : [];

  // What the customer book wrote in the form, to take it out again if the number changes.
  const [filled, setFilled] = useState<CustomerFill | null>(null);
  // The same for the email: what the book put there, so that emptying the box takes it off the customer.
  const [filledEmail, setFilledEmail] = useState('');
  // An area that was chosen is too big for a pin: the map goes there and waits for one.
  const [look, setLook] = useState<Point | null>(null);
  // A street that was chosen from the list. Another one may have the same name.
  const [street, setStreet] = useState<PlaceMatch | null>(null);
  // Empty once a suggestion is chosen, until the shop types again.
  const [typedAddress, setTypedAddress] = useState('');
  const addressQuery = useDeferredValue(typedAddress);
  const places = usePlaces(customers);
  const placeMatches = useMemo(() => suggestPlaces(places, addressQuery, shop ?? MAP_HOME), [places, addressQuery, shop]);

  const [settled, setSettled] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSettled(form.address), SETTLED_MS);
    return () => clearTimeout(t);
  }, [form.address]);
  /** Where the words say it is: a pin for the shop to correct. */
  const locate = (address: string): Located | null =>
    street && address.includes(street.name) ? { lat: street.lat, lng: street.lng, name: street.name, rough: true } : locateAddress(places, address, shop ?? MAP_HOME);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const located = useMemo(() => locate(settled), [settled, street, places, shop]);
  // The one that the shop took off the map doesn't come back.
  const [refused, setRefused] = useState('');
  const guess = !pin && spot(located) !== refused ? located : null;

  // The fee that the admin's settings give this door. Undefined while asked; null when there is no answer
  // (a database that wasn't updated), and then the shop writes it.
  const [quote, setQuote] = useState<FeeQuote | null | undefined>(undefined);
  const door = pin ?? guess;
  const doorAt = spot(door);
  useEffect(() => {
    let live = true;
    getSupabase()
      .rpc('delivery_fee_quote', door ? { p_lat: door.lat, p_lng: door.lng } : {})
      .then(({ data, error: err }) => {
        if (live) setQuote(err ? null : (data?.[0] ?? null));
      });
    return () => {
      live = false;
    };
    // The point by its numbers: the object is made again on every draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doorAt]);

  const phone = normalizeEgyptPhone(form.customerPhone);
  const location = useCustomerLocation((from, p) => {
    if (from === phone) setPin(p);
  });
  const asked = location.asked?.phone === phone ? location.asked : null;
  const sent = location.asked?.point ?? null;
  /** The pin, unless it is the door that another number's customer sent. */
  const pinFor = (number: string | null) => (sent && number === location.asked?.phone ? sent : sent && pin?.lat === sent.lat && pin.lng === sent.lng ? null : pin);

  function fill(c: Customer | null, chosen: boolean, customerPhone: string) {
    const number = normalizeEgyptPhone(customerPhone);
    const next = c && { name: c.name, address: c.address, pin: c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng } : null };
    const now = { name: form.customerName, address: form.address, pin: pinFor(number) };
    const result = fillFromCustomer(now, filled, next, chosen);
    const typedEmail = form.customerEmail === filledEmail ? '' : form.customerEmail;
    const customerEmail = chosen ? c?.email || typedEmail : typedEmail || c?.email || '';
    setForm((f) => ({ ...f, customerPhone, customerName: result.name, address: result.address, customerEmail }));
    setFilledEmail(c?.email ?? '');
    setPin(result.pin);
    setFilled(next);
    setPicked(c?.id ?? null);
    setTypedAddress('');
  }

  function typePhone(customerPhone: string) {
    const number = normalizeEgyptPhone(customerPhone);
    const c = (number && customers?.find((x) => x.phone === number)) || null;
    setQuery(customerPhone);
    setTyping('phone');
    if (c) return fill(c, false, customerPhone);
    if (filled) return fill(null, false, customerPhone);
    setPin(pinFor(number));
    setForm((f) => ({ ...f, customerPhone }));
    setPicked(null);
  }

  function pickPlace(p: PlaceMatch) {
    setForm((f) => ({ ...f, address: applyPlace(f.address, p) }));
    setTypedAddress('');
    // The customer knows their door better than a name on the map.
    if (asked?.point) return;
    const point = { lat: p.lat, lng: p.lng };
    const exact = p.kind === 'place' || p.kind === 'saved';
    setPin(exact ? point : null);
    setStreet(p.kind === 'street' ? p : null);
    setLook(p.kind === 'area' ? point : null);
  }

  function takeAddress(address: string) {
    setForm((f) => ({ ...f, address }));
    setTypedAddress('');
  }

  // Whether the form holds what a receipt said. The next photo is another receipt, so that customer goes.
  const fromReceipt = useRef(false);
  const feeFromReceipt = useRef(false);
  const lastSend = useRef<{ form: string; ref: string } | null>(null);
  // The sum that a reading wrote: the full reading may correct it, or find that it was on credit.
  const sumFromReceipt = useRef('');
  function forgetReceipt() {
    if (!fromReceipt.current) return;
    fromReceipt.current = false;
    sumFromReceipt.current = '';
    // The note is the shop's own word, and so is the fee unless the receipt wrote it.
    const fee = feeFromReceipt.current;
    feeFromReceipt.current = false;
    setForm((f) => ({ ...f, customerPhone: '', customerName: '', customerEmail: '', address: '', orderValue: '', location: '', fee: fee ? EMPTY.fee : f.fee }));
    setPin(null);
    setFilled(null);
    setFilledEmail('');
    setPicked(null);
    setStreet(null);
    setLook(null);
    setRefused('');
    setSettled('');
    setTypedAddress('');
    setQuery('');
    setError('');
  }

  // Reading takes a while, and the shop may go on writing meanwhile: only what is still empty is filled.
  const receipt = useReceiptReader((read: ReceiptCustomer) => {
    fromReceipt.current = true;
    const number = form.customerPhone.trim() ? '' : read.phone;
    const saved = number ? customers?.find((c) => c.phone === number) : null;
    if (number) typePhone(toLocalEgyptPhone(number));
    // Still as a reading left it: the shop hasn't written over it.
    const ours = !!sumFromReceipt.current && form.orderValue === sumFromReceipt.current;
    if (ours && !read.amount) {
      sumFromReceipt.current = '';
      setForm((f) => ({ ...f, orderValue: '' }));
    }
    // The two go together: with the delivery service taken out of the sum, it is the fee.
    // On credit there is no amount to write, only the fee.
    if ((read.amount || read.delivery) && (ours || !form.orderValue.trim())) {
      if (read.delivery) feeFromReceipt.current = true;
      if (read.amount) sumFromReceipt.current = String(read.amount);
      setForm((f) => ({ ...f, ...(read.amount ? { orderValue: String(read.amount) } : {}), ...(read.delivery ? { fee: String(read.delivery) } : {}) }));
    }
    if (read.name) setForm((f) => ({ ...f, customerName: f.customerName || read.name }));
    if (read.address && !form.address.trim() && !saved?.address) takeAddress(read.address);
  }, forgetReceipt, !!shop && hasBlocks(places, shop));

  async function submit() {
    const typed = form.customerPhone.trim();
    if (typed && !phone) return setError(tr('رقم موبايل العميل مش صحيح.'));
    // The receipt's own delivery fee is what the customer was told. Otherwise the database works it out.
    const writesFee = (feeFromReceipt.current && !!form.fee) || quote === null;
    const fee = writesFee ? parseMoney(form.fee || OLD_FEE) : undefined;
    if (fee === null) return setError(tr('اكتب رسوم التوصيل بالأرقام.'));
    // Left empty, the value isn't written yet. A receipt sold on credit has nothing to collect.
    const value = form.orderValue.trim() ? parseMoney(form.orderValue) : receipt.found?.credit === 'all' ? 0 : undefined;
    if (value === null) return setError(tr('اكتب قيمة الأوردر بالأرقام. لو العميل دافع قبل كده، اكتب 0.'));
    const email = messages ? form.customerEmail.trim() : '';
    if (email && !isLoginEmail(email)) return setError(tr('اكتب الإيميل صح.'));
    let address = form.address.trim();
    // The pin says where the door is. Without one, or a customer who may be sending it, the words have to.
    if (address.length < 5 && !pin && !asked) return setError(NO_PLACE);
    setBusy(true);
    setError('');
    // The customer may have answered in the last few seconds.
    const late = pin ? null : await location.check();
    const door = pin ?? (late?.phone === phone ? late.point : null);
    if (!door && address.length < 5) {
      setBusy(false);
      return setError(NO_PLACE);
    }
    const words = !door && spot(located) !== refused ? locate(address) : null;
    const point = door ?? words;
    // Couriers read this before they accept, when they don't see the pin yet.
    if (door && !address) address = (await describePoint(door)) || tr('المكان متحدد على الخريطة');
    // Sent again unchanged, after an answer that never came, it is the same order.
    const asked_for = JSON.stringify([phone, fee ?? '', value ?? '', form.customerName.trim(), form.note.trim(), form.address.trim()]);
    if (lastSend.current?.form !== asked_for) lastSend.current = { form: asked_for, ref: newRequestRef() };
    const { error: err } = await getSupabase().rpc('request_courier', {
      p_request_ref: lastSend.current.ref,
      p_dropoff_address: address,
      p_customer_phone: phone ?? '',
      // Null is for the database to fill: the generated types don't know that an argument may be null.
      p_delivery_fee: (fee ?? null) as number,
      p_order_value: (value ?? null) as number,
      p_customer_name: form.customerName.trim(),
      p_note: form.note.trim(),
      ...(point ? { p_dropoff_lat: point.lat, p_dropoff_lng: point.lng } : {}),
      ...(words?.rough ? { p_dropoff_rough: true } : {}),
    });
    if (err) {
      setBusy(false);
      return setError(errorMessageAr(err));
    }
    lastSend.current = null;
    // The order has put the customer in the book; the email goes on them. Nothing to do when the box is as the book filled it.
    const emailError = messages && phone && email !== filledEmail ? (await getSupabase().rpc('set_shop_customer_email', { p_phone: phone, p_email: email })).error : null;
    setBusy(false);
    router.back();
    if (emailError) {
      logEvent('warn', 'customer.email_not_saved', emailError.code ?? '');
      await askSheet({ icon: 'alert-circle-outline', title: tr('الأوردر اتطلب، بس الإيميل ما اتحفظش'), lines: [errorMessageAr(emailError), tr('ضيفه من «العملاء» قبل ما الطيار يستلم.')], ok: tr('تمام') });
    }
  }

  return (
    <RequestCourier
      form={form}
      onChange={(patch) => {
        if (patch.customerPhone !== undefined) return typePhone(patch.customerPhone);
        setForm((f) => ({ ...f, ...patch }));
        if (patch.address !== undefined) setTypedAddress(patch.address);
        // Correcting the name of a customer already found is not a search for another.
        if (patch.customerName !== undefined && !picked) {
          setQuery(patch.customerName);
          setTyping('name');
        }
        // A pasted link moves the pin to where it points.
        if (patch.location !== undefined) {
          const found = parseLatLng(patch.location);
          if (found) setPin(found);
        }
      }}
      pinFound={form.location.trim() ? !!parseLatLng(form.location) : null}
      shop={shop ?? null}
      pin={pin}
      guess={guess}
      notFound={!pin && !located && !asked && places.length > 0 && settled === form.address && form.address.trim().length >= 8}
      onPick={(p) => {
        setPin(p);
        if (!p) setRefused(spot(located));
      }}
      look={look}
      receipt={receipt.ready ? <ReceiptReader {...receipt} address={form.address} onUse={takeAddress} /> : null}
      suggestions={<CustomerSuggestions matches={matches} onPick={(c) => fill(c, true, toLocalEgyptPhone(c.phone))} />}
      suggestUnder={typing}
      known={!!filled?.address && form.address === filled.address}
      places={<PlaceSuggestions matches={placeMatches} onPick={pickPlace} />}
      messages={messages}
      quote={quote}
      receiptFee={feeFromReceipt.current && !!form.fee}
      ask={{
        state: asked?.point ? 'arrived' : asked ? 'waiting' : 'idle',
        busy: location.asking,
        error: location.error,
        onAsk: () => location.ask(phone, form.customerName),
      }}
      error={error}
      busy={busy}
      onSubmit={submit}
      onBack={() => router.back()}
    />
  );
}
