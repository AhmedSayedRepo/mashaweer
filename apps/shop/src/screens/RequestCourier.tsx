import { Body, Button, ErrorText, Field, Panel, Screen, StatusNote, space } from '@mashaweer/mobile';
import type { Located } from '@mashaweer/shared';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { DropoffPicker, type Point } from './maps';

export type RequestForm = {
  address: string;
  customerPhone: string;
  customerName: string;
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
  /** Asking the customer for their location by WhatsApp. */
  ask: { state: 'idle' | 'waiting' | 'arrived'; busy: boolean; error: string; onAsk: () => void };
  error: string;
  busy: boolean;
  onSubmit: () => void;
  onBack: () => void;
};

export function RequestCourier({ form, onChange, pinFound, shop, pin, guess, notFound, look, onPick, receipt, suggestions, suggestUnder, known, places, ask, error, busy, onSubmit, onBack }: Props) {
  return (
    <Screen sign={{ title: 'اطلب طيار', onBack }}>
      <Body muted>أول طيار يقبل من منطقتك هييجي يستلم.</Body>
      <Panel title="العميل">
        {receipt}
        <Field testID="customer-phone-input" label="موبايل العميل" placeholder="01012345678" hint="لو محفوظ عندك، هيظهر تحت." keyboardType="phone-pad" ltr value={form.customerPhone} onChangeText={(v) => onChange({ customerPhone: v })} />
        {suggestUnder === 'phone' ? suggestions : null}
        <Field testID="customer-name-input" label="اسم العميل (اختياري)" value={form.customerName} onChangeText={(v) => onChange({ customerName: v })} />
        {suggestUnder === 'name' ? suggestions : null}
        {known ? <StatusNote testID="customer-known" tone="success" title="عميل محفوظ">{pin ? 'كتبنا عنوانه وحطينا مكانه على الخريطة. راجعهم.' : 'كتبنا عنوانه. راجعه.'}</StatusNote> : null}
        <Field testID="address-input" label={pin ? 'عنوان التوصيل (اختياري)' : 'عنوان التوصيل'} placeholder="الشارع، العمارة، الدور، علامة مميزة" hint={pin ? 'المكان على الخريطة كفاية. العمارة والشقة بيساعدوا الطيار عند الباب.' : undefined} value={form.address} onChangeText={(v) => onChange({ address: v })} multiline />
        {places}
      </Panel>
      <Panel title="مكان العميل (اختياري)">
        {ask.state === 'arrived' ? (
          <StatusNote testID="location-arrived" tone="success" title="العميل بعت مكانه">
            الدبوس على بابه، واتحفظ عندك للمرة الجاية.
          </StatusNote>
        ) : (
          <>
            {ask.state === 'waiting' ? (
              <StatusNote testID="location-waiting" tone="info" title="مستنيين العميل يبعت مكانه">
                مش لازم تستنى: اطلب الطيار، والمكان هيتضاف للأوردر أول ما العميل يبعته.
              </StatusNote>
            ) : null}
            <Button testID="ask-location" variant="secondary" icon="whatsapp" title={ask.state === 'waiting' ? 'ابعت اللينك تاني' : 'اطلب المكان من العميل'} onPress={ask.onAsk} loading={ask.busy} />
            {ask.state === 'idle' ? <Body muted>هيوصله لينك على واتساب، والدبوس يتحط لوحده.</Body> : null}
            <ErrorText>{ask.error}</ErrorText>
          </>
        )}
        {shop ? (
          <>
            {guess ? (
              <StatusNote testID="pin-guess" tone={guess.rough ? 'warning' : 'success'} title={guess.rough ? `حطينا الدبوس عند ${guess.name} بالتقريب` : 'الدبوس على مكان وصّلتله قبل كده'}>
                {guess.rough ? 'اسحبه لباب العميل. لو سبته كده، الطيار هيعرف إن المكان تقريبي.' : 'اسحبه لو مش في مكانه بالظبط.'}
              </StatusNote>
            ) : notFound ? (
              <StatusNote testID="pin-not-found" tone="info" title="مش لاقيين العنوان ده على الخريطة">
                دوس على الخريطة عند باب العميل، أو اطلب المكان منه.
              </StatusNote>
            ) : (
              <Body muted>{pin ? 'اسحب الدبوس الأحمر لباب العميل لو محتاج.' : 'أو دوس على باب العميل في الخريطة.'}</Body>
            )}
            <DropoffPicker shop={shop} pin={pin ?? guess} look={look} onPick={onPick} />
            {guess?.rough ? <Button testID="pin-right" variant="secondary" icon="map-marker-check-outline" title="المكان مظبوط" onPress={() => onPick({ lat: guess.lat, lng: guess.lng })} /> : null}
            {pin || guess ? <Button testID="pin-remove" variant="quiet" icon="map-marker-remove-outline" title="شيل الدبوس" onPress={() => onPick(null)} /> : null}
          </>
        ) : null}
        <Field
          label="أو الصق لينك اللوكيشن"
          placeholder="لينك جوجل ماب من العميل"
          ltr
          value={form.location}
          onChangeText={(v) => onChange({ location: v })}
          hint={
            pinFound === false
              ? 'اللينك ده مفيهوش مكان، واللينكات القصيرة لسه مش شغالة. حط الدبوس على الخريطة.'
              : pinFound
                ? 'تمام، الدبوس اتحط على مكان اللينك.'
                : undefined
          }
        />
      </Panel>
      <Panel title="الحساب">
        <View style={styles.sums}>
          <View style={styles.sum}>
            <Field testID="fee-input" label="رسوم التوصيل" keyboardType="numeric" ltr value={form.fee} onChangeText={(v) => onChange({ fee: v })} />
          </View>
          <View style={styles.sum}>
            <Field testID="order-value-input" label="قيمة الأوردر" keyboardType="numeric" ltr value={form.orderValue} onChangeText={(v) => onChange({ orderValue: v })} />
          </View>
        </View>
        <Body muted>الطيار يحصّل قيمة الأوردر من غير التوصيل. لو مدفوعة، اكتب 0.</Body>
        <Field label="ملاحظة للطيار (اختياري)" value={form.note} onChangeText={(v) => onChange({ note: v })} />
      </Panel>
      <ErrorText>{error}</ErrorText>
      <Button testID="request-submit" icon="moped" title="اطلب طيار" onPress={onSubmit} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Bottom-aligned, so the boxes stay level if one label wraps.
  sums: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3] },
  sum: { flex: 1 },
});
