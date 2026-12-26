import { useState, type ReactNode } from 'react';
import { Image, Linking, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { getSupabase } from './supabase';
import { colors, space, glass } from './theme';
import { Body, Button, ErrorText } from './ui';
import { tr } from '@mashaweer/shared';

/** Where the photo of an order's receipt is kept (see 20261227002100_order_receipts.sql). */
export const RECEIPTS = 'order-receipts';
export const receiptFile = (orderId: string) => `${orderId}/receipt`;
/** The photo of the customer's transfer, beside it (20261227003000_transfers.sql). */
export const transferFile = (orderId: string) => `${orderId}/transfer`;

/** The receipt of an order, or another photo of it, on the whole screen. `children` draws the button that opens it. */
export function Receipt({ orderId, file = receiptFile(orderId), title = tr('صورة الريسيت'), children }: { orderId: string; file?: string; title?: string; children: (open: () => void) => ReactNode }) {
  const [shown, setShown] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  async function open() {
    setShown(true);
    setUrl(null);
    setState('loading');
    // The address works for ten minutes, and the database gives it only to someone who may see this order's receipt.
    const { data, error } = await getSupabase().storage.from(RECEIPTS).createSignedUrl(file, 600);
    if (error) setState('failed');
    else setUrl(data.signedUrl);
  }
  const close = () => setShown(false);

  return (
    <>
      {children(open)}
      <Modal visible={shown} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.page} testID="receipt-full">
            <View style={styles.photo}>
              {url ? (
                <Image
                  testID="receipt-photo"
                  source={{ uri: url }}
                  accessibilityLabel={title}
                  resizeMode="contain"
                  style={StyleSheet.absoluteFill}
                  onLoad={() => setState('ready')}
                  onError={() => setState('failed')}
                />
              ) : null}
              {state === 'loading' ? <Body muted>{tr('بنحمّل الصورة…')}</Body> : null}
              {state === 'failed' ? <ErrorText>{tr('الصورة ما فتحتش. اتأكد من النت وجرّب تاني.')}</ErrorText> : null}
            </View>
            <View style={styles.foot}>
              {state === 'failed' ? <Button title={tr('جرّب تاني')} onPress={open} /> : <Button testID="receipt-done" title={tr('تمام')} onPress={close} />}
              {state === 'failed' ? <Button variant="quiet" title={tr('اقفل')} onPress={close} /> : null}
              {/* The browser zooms with two fingers, for the small print. */}
              {state === 'ready' && url ? <Button variant="quiet" title={tr('كبّرها في المتصفح')} onPress={() => Linking.openURL(url)} /> : null}
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, ...glass.page },
  photo: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[4] },
  foot: { padding: space[4], gap: space[2] },
});
