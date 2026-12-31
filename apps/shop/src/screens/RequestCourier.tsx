import { Body, Button, Columns, ErrorText, Field, Panel, Screen, StatusNote, space, useWide } from '@mashaweer/mobile';
import { type Located, formatEgp } from '@mashaweer/shared';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { DropoffPicker, type Point } from './maps';
import { tr, currentLang } from '@mashaweer/shared';

export type RequestForm = {
  address: string;
  customerPhone: string;
  customerName: string;
  customerEmail: string;
  fee: string;
  orderValue: string;
  location: string;
  note: string;
};

type Props = {
  form: RequestForm;
  onChange: (patch: Partial<RequestForm>) => void;
  pinFound: boolean | null;
  /** The shop's own point; without it (still loading) the map is left out. */
  shop: Point | null;
  pin: Point | null;
  /** Where the words of the address say it is, until someone puts the pin. */
  guess: Located | null;
  /** The address is written, and names nothing on the map. */
  notFound: boolean;
  /** An area to show on the map while there is no pin. */
  look: Point | null;
  onPick: (p: Point | null) => void;
  /** Filling the customer in from a photo of the receipt. */
  receipt?: ReactNode;
  /** Saved customers matching the phone or name being typed. */
  suggestions?: ReactNode;
  /** The field they belong under. */
  suggestUnder: 'phone' | 'name';
  /** The number is a saved customer's, and the address came from the book. */
  known: boolean;
  /** Streets and places matching the address being typed. */
  places?: ReactNode;
  /** Whether anything goes to the customer: their email, and asking for their location. */
  messages: boolean;
  /** The fee from the admin's settings. Undefined while asked, null when the shop writes it. */
  quote: { fee: number; how: string } | null | undefined;
  /** The fee in the form is the one the receipt prints. */
  receiptFee: boolean;
  /** Asking the customer for their location by WhatsApp. */
  ask: { state: 'idle' | 'waiting' | 'arrived'; busy: boolean; error: string; onAsk: () => void };
  error: string;
  busy: boolean;
  onSubmit: () => void;
  onBack: () => void;
};

export function RequestCourier({ form, onChange, pinFound, shop, pin, guess, notFound, look, onPick, receipt, suggestions, suggestUnder, known, places, messages, quote, receiptFee, ask, error, busy, onSubmit, onBack }: Props) {
  const wide = useWide();
  const who = (
    <>
      <Panel title={tr('العميل')}>
        {receipt}
        <Field testID="customer-phone-input" label={tr('موبايل العميل (اختياري)')} placeholder="01012345678" hint={tr('لو محفوظ عندك، هيظهر تحت.')} keyboardType="phone-pad" ltr value={form.customerPhone} onChangeText={(v) => onChange({ customerPhone: v })} />
        {suggestUnder === 'phone' ? suggestions : null}
        <Field testID="customer-name-input" label={tr('اسم العميل (اختياري)')} value={form.customerName} onChangeText={(v) => onChange({ customerName: v })} />
        {suggestUnder === 'name' ? suggestions : null}
        {messages ? <Field testID="customer-email-input" label={tr('إيميل العميل (اختياري)')} hint={tr('أول ما الطيار يستلم الأوردر، لينك المتابعة وكود التسليم يتبعتوا له عليه لوحدهم.')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} ltr value={form.customerEmail} onChangeText={(v) => onChange({ customerEmail: v })} /> : null}
        {known ? <StatusNote testID="customer-known" tone="success" title={tr('عميل محفوظ')}>{pin ? tr('كتبنا عنوانه وحطينا مكانه على الخريطة. راجعهم.') : tr('كتبنا عنوانه. راجعه.')}</StatusNote> : null}
        <Field testID="address-input" label={pin ? tr('عنوان التوصيل (اختياري)') : tr('عنوان التوصيل')} placeholder={tr('الشارع، العمارة، الدور، علامة مميزة')} hint={pin ? tr('المكان على الخريطة كفاية. العمارة والشقة بيساعدوا الطيار عند الباب.') : undefined} value={form.address} onChangeText={(v) => onChange({ address: v })} multiline />
        {places}
      </Panel>
    </>
  );
  const where = (
    <>
      <Panel title={tr('مكان العميل (اختياري)')}>
        {messages ? (
          <>
        {ask.state === 'arrived' ? (
          <StatusNote testID="location-arrived" tone="success" title={tr('العميل بعت مكانه')}>{tr('الدبوس على بابه، واتحفظ عندك للمرة الجاية.')}</StatusNote>
        ) : (
          <>
            {ask.state === 'waiting' ? (
              <StatusNote testID="location-waiting" tone="info" title={tr('مستنيين العميل يبعت مكانه')}>{tr('مش لازم تستنى: اطلب الطيار، والمكان هيتضاف للأوردر أول ما العميل يبعته.')}</StatusNote>
            ) : null}
            <Button testID="ask-location" variant="secondary" icon="whatsapp" title={ask.state === 'waiting' ? tr('ابعت اللينك تاني') : tr('اطلب المكان من العميل')} onPress={ask.onAsk} loading={ask.busy} />
            {ask.state === 'idle' ? <Body muted>{tr('هيوصله لينك على واتساب، والدبوس يتحط لوحده.')}</Body> : null}
            <ErrorText>{ask.error}</ErrorText>
          </>
        )}
          </>
        ) : null}
        {shop ? (
          <>
            {guess ? (
              <StatusNote testID="pin-guess" tone={guess.rough ? 'warning' : 'success'} title={guess.rough ? tr('حطينا الدبوس عند {0} بالتقريب', guess.name) : tr('الدبوس على مكان وصّلتله قبل كده')}>
                {guess.rough ? tr('اسحبه لباب العميل. لو سبته كده، الطيار هيعرف إن المكان تقريبي.') : tr('اسحبه لو مش في مكانه بالظبط.')}
              </StatusNote>
            ) : notFound ? (
              <StatusNote testID="pin-not-found" tone="info" title={tr('مش لاقيين العنوان ده على الخريطة')}>{messages ? tr('دوس على الخريطة عند باب العميل، أو اطلب المكان منه.') : tr('دوس على الخريطة عند باب العميل.')}</StatusNote>
            ) : (
              <Body muted>{pin ? tr('اسحب الدبوس الأحمر لباب العميل لو محتاج.') : tr('أو دوس على باب العميل في الخريطة.')}</Body>
            )}
            <DropoffPicker shop={shop} pin={pin ?? guess} look={look} onPick={onPick} />
            {guess?.rough ? <Button testID="pin-right" variant="secondary" icon="map-marker-check-outline" title={tr('المكان مظبوط')} onPress={() => onPick({ lat: guess.lat, lng: guess.lng })} /> : null}
            {pin || guess ? <Button testID="pin-remove" variant="quiet" icon="map-marker-remove-outline" title={tr('شيل الدبوس')} onPress={() => onPick(null)} /> : null}
          </>
        ) : null}
        <Field
          label={tr('أو الصق لينك اللوكيشن')}
          placeholder={tr('لينك جوجل ماب من العميل')}
          ltr
          value={form.location}
          onChangeText={(v) => onChange({ location: v })}
          hint={
            pinFound === false
              ? tr('اللينك ده مفيهوش مكان، واللينكات القصيرة لسه مش شغالة. حط الدبوس على الخريطة.')
              : pinFound
                ? tr('تمام، الدبوس اتحط على مكان اللينك.')
                : undefined
          }
        />
      </Panel>
    </>
  );
  const money = (
    <>
      <Panel title={currentLang() === 'en' ? 'Amounts' : 'الحساب'}>
        {quote === null ? null : (
          <View style={styles.sums}>
            <Body>{tr('رسوم التوصيل')}</Body>
            <View style={styles.sum}>
              <Body testID="fee-shown">
                {receiptFee
                  ? tr('{0}، من الريسيت', formatEgp(Number(form.fee)))
                  : quote === undefined
                    ? tr('بنحسب…')
                    : quote.how === 'distance'
                      ? tr('{0}، حسب المسافة', formatEgp(Number(quote.fee)))
                      : formatEgp(Number(quote.fee))}
              </Body>
            </View>
          </View>
        )}
        <View style={styles.sums}>
          {quote === null ? (
            <View style={styles.sum}>
              <Field testID="fee-input" label={tr('رسوم التوصيل')} keyboardType="numeric" ltr value={form.fee} onChangeText={(v) => onChange({ fee: v })} />
            </View>
          ) : null}
          <View style={styles.sum}>
            <Field testID="order-value-input" label={tr('قيمة الأوردر (اختياري)')} keyboardType="numeric" ltr value={form.orderValue} onChangeText={(v) => onChange({ orderValue: v })} />
          </View>
        </View>
        <Body muted>{tr('الطيار يحصّل قيمة الأوردر من غير التوصيل. لو مدفوعة، اكتب 0. لو سبتها فاضية، بتتكتب من الريسيت لما الطيار يصوّره.')}</Body>
        <Field label={tr('ملاحظة للطيار (اختياري)')} value={form.note} onChangeText={(v) => onChange({ note: v })} />
      </Panel>
      <ErrorText>{error}</ErrorText>
      <Button testID="request-submit" icon="moped" title={tr('اطلب طيار')} onPress={onSubmit} loading={busy} />
    </>
  );
  return (
    <Screen width={1100} sign={{ title: tr('اطلب طيار'), onBack }}>
      <Body muted>{tr('أول طيار يقبل من منطقتك هييجي يستلم.')}</Body>
      {/* On a computer the map stands beside what is typed. */}
      {wide ? (
        <Columns first={<>{who}{money}</>} second={where} />
      ) : (
        <>
          {who}
          {where}
          {money}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Bottom-aligned, so the boxes stay level if one label wraps.
  sums: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3] },
  sum: { flex: 1 },
});
