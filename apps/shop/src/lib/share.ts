import { askSheet, getSupabase, logEvent } from '@mashaweer/mobile';
import { errorMessageAr, trackMessageAr, whatsAppLink, tr } from '@mashaweer/shared';
import { Linking } from 'react-native';
import { loadOrders } from './orders';

/** Opens WhatsApp on the customer's chat with the order's message ready. Returns what went wrong, or null. */
export async function shareWithCustomer(id: string): Promise<string | null> {
  try {
    const [{ data, error }, orders] = await Promise.all([getSupabase().rpc('shop_order_share', { p_order: id }), loadOrders()]);
    if (error) return errorMessageAr(error);
    const row = data?.[0];
    if (!row?.customer_phone) return tr('مفيش رقم للعميل في الأوردر ده.');
    const code = orders.find((o) => o.id === id)?.delivery_code;
    await Linking.openURL(whatsAppLink(row.customer_phone, trackMessageAr({ ...row, delivery_code: code }))).catch(() => {
      throw new Error('no_whatsapp');
    });
    return null;
  } catch (e) {
    return e instanceof Error && e.message === 'no_whatsapp' ? tr('واتساب مش متسطّب على الموبايل ده.') : errorMessageAr(e as Error);
  }
}

/** The shop pressed a notification that offers the customer's message: the same, from wherever they are in the app. */
export async function shareFromNotification(data: Record<string, unknown>) {
  logEvent('info', 'push.tap', String(data.status ?? ''), { share: data.share === true });
  if (data.share !== true || typeof data.order_id !== 'string') return;
  for (;;) {
    const problem = await shareWithCustomer(data.order_id);
    if (!problem) return;
    logEvent('warn', 'share.failed', problem);
    if (!(await askSheet({ icon: 'whatsapp', title: tr('رسالة العميل ما اتفتحتش'), lines: [problem], ok: tr('حاول تاني') }))) return;
  }
}
