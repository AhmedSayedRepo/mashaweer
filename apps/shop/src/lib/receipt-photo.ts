import { allowCamera, whileHeld } from '@mashaweer/mobile';
import { requireOptionalNativeModule } from 'expo';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/**
 * A photo of a receipt as base64. Null when the person changed their mind, 'denied' when the camera isn't allowed.
 * The app installed before the camera was added to it (1.1.0) picks a photo that was already taken.
 */
export async function getReceiptPhoto(): Promise<string | 'denied' | null> {
  if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExponentImagePicker')) {
    const res = await whileHeld(() => DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true }));
    return res.assets?.[0] ? new File(res.assets[0].uri).base64() : null;
  }
  // Loaded only here: importing it without its native part stops the app.
  const ImagePicker = await import('expo-image-picker');
  if (!(await allowCamera(ImagePicker))) return 'denied';
  const res = await whileHeld(() => ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6, base64: true }));
  return res.assets?.[0]?.base64 ?? null;
}
