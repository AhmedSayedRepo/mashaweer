import { type Point, getSupabase, useAutoRefresh } from '@mashaweer/mobile';
import { errorMessageAr, locationMessageAr, whatsAppLink, tr } from '@mashaweer/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

type Asked = { id: string; phone: string; point: Point | null };

/** Asks the customer for their location by WhatsApp, and watches for the answer while the order is being written. */
export function useCustomerLocation(onPoint: (phone: string, p: Point) => void) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');

  /** `phone` is null when the number isn't a right one. */
  async function ask(phone: string | null, name: string) {
    if (!phone) return setError(tr('اكتب رقم موبايل العميل الأول، عشان نبعتله اللينك.'));
    setAsking(true);
    setError('');
    const { data, error: err } = await getSupabase().rpc('request_customer_location', { p_phone: phone });
    setAsking(false);
    const row = data?.[0];
    if (err || !row) return setError(errorMessageAr(err));
    setAsked({ id: row.id, phone, point: null });
    Linking.openURL(whatsAppLink(phone, locationMessageAr({ customer_name: name, shop_name: row.shop_name, token: row.token }))).catch(() =>
      setError(tr('واتساب مش متسطّب على الموبايل ده.')),
    );
  }

  // The number in the form can change while the answer is on its way.
  const arrived = useRef(onPoint);
  useEffect(() => {
    arrived.current = onPoint;
  });

  const waiting = asked && !asked.point ? asked : null;
  const check = useCallback(async (): Promise<{ phone: string; point: Point } | null> => {
    if (!waiting) return null;
    const { data } = await getSupabase().from('location_requests').select('lat, lng').eq('id', waiting.id).maybeSingle();
    if (data?.lat == null || data.lng == null) return null;
    const point = { lat: data.lat, lng: data.lng };
    setAsked({ ...waiting, point });
    arrived.current(waiting.phone, point);
    return { phone: waiting.phone, point };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting?.id]);
  useAutoRefresh(check, 5000);

  return { asked, asking, error, ask, check };
}
