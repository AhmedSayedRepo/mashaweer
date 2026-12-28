import { getSupabase, uploadFeeScreenshot, useLiveList, whileHeld } from '@mashaweer/mobile';
import { type Database, errorMessageAr, isMissingFunction, tr } from '@mashaweer/shared';
import { requireOptionalNativeModule } from 'expo';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export type ShopFee = Database['public']['Functions']['shop_fee']['Returns'][number];

async function loadFee(): Promise<ShopFee[]> {
  const { data, error } = await getSupabase().rpc('shop_fee');
  // A database that was not updated yet takes no payments.
  if (isMissingFunction(error)) return [];
  if (error) throw error;
  return data ?? [];
}

/** The shop's monthly amount and what became of the last screenshot. The owner's only. Null until known. */
export function useShopFee(owner: boolean) {
  const { items, error, reload } = useLiveList<ShopFee>(owner ? loadFee : async () => [], { tables: ['fee_transfers'], channel: 'shop-fee', pollMs: 30000, onScreenOnly: true });
  return { fee: items?.[0] ?? null, loaded: items !== null, failed: error, reload };
}

/** An admin set the shop's amount and the number to send it to. */
export const feeByTransfer = (fee: ShopFee | null): boolean => !!fee && Number(fee.fee_egp) > 0 && !!fee.pay_number;

export const feeChecking = (fee: ShopFee | null): boolean => fee?.state === 'waiting' || fee?.state === 'checking';

async function pickScreenshot() {
  // The app installed before the photo picker was added to it (1.1.0) picks the file instead.
  if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExponentImagePicker')) {
    const res = await whileHeld(() => DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true }));
    return res.assets?.[0] ?? null;
  }
  // Loaded only here: importing it without its native part stops the app.
  const ImagePicker = await import('expo-image-picker');
  const res = await whileHeld(() => ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 }));
  return res.assets?.[0] ?? null;
}

/** Picks the screenshot and sends it. Returns an error message, or null when it was sent or cancelled. */
export async function sendFee(userId: string): Promise<string | null> {
  const asset = await pickScreenshot();
  if (!asset) return null;
  const bytes = Platform.OS === 'web' ? await (await fetch(asset.uri)).arrayBuffer() : await new File(asset.uri).bytes();
  const id = await uploadFeeScreenshot(userId, { bytes, type: asset.mimeType ?? 'image/jpeg' });
  if (!id) return tr('الصورة ما اترفعتش. اتأكد من النت وجرّب تاني.');
  const { error } = await getSupabase().rpc('shop_send_fee', { p_id: id });
  return error ? errorMessageAr(error) : null;
}
