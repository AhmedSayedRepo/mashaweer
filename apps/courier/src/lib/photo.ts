import { allowCamera, logError, whileHeld } from '@mashaweer/mobile';
import { requireOptionalNativeModule } from 'expo';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export type PhotoSource = 'camera' | 'library';
export type Photo = { bytes: Uint8Array | ArrayBuffer; type: string };

/**
 * The photo made smaller, as a JPEG. Null when the installed app can't (it was built before this) or it
 * failed: the photo then goes as it is.
 */
async function shrunk(asset: ImagePicker.ImagePickerAsset, longSide: number): Promise<string | null> {
  if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExpoImageManipulator')) return null;
  try {
    // Loaded only here: importing it without its native part stops the app.
    const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
    const side = asset.width >= asset.height ? { width: longSide } : { height: longSide };
    const image = await ImageManipulator.manipulate(asset.uri).resize(side).renderAsync();
    return (await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG })).uri;
  } catch (e) {
    logError('photo.shrink_failed', e, undefined, 'warn');
    return null;
  }
}

/**
 * Takes or picks one photo. Null when the person changed their mind, 'denied' when the camera isn't allowed.
 * `longSide`: a larger photo is made this many pixels on its longer side before it is sent.
 */
export async function getPhoto(source: PhotoSource, quality: number, longSide?: number): Promise<Photo | 'denied' | null> {
  // Picking from the gallery uses the system photo picker, which needs no permission.
  if (source === 'camera' && !(await allowCamera(ImagePicker))) return 'denied';
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality, allowsEditing: false };
  const result = await whileHeld(() => (source === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options)));
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const small = longSide && Math.max(asset.width, asset.height) > longSide ? await shrunk(asset, longSide) : null;
  const uri = small ?? asset.uri;
  const bytes = Platform.OS === 'web' ? await (await fetch(uri)).arrayBuffer() : await new File(uri).bytes();
  return { bytes, type: small ? 'image/jpeg' : (asset.mimeType ?? 'image/jpeg') };
}
