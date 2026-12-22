import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export type PhotoSource = 'camera' | 'library';
export type Photo = { bytes: Uint8Array | ArrayBuffer; type: string };

/** Takes or picks one photo. Null when the person changed their mind, 'denied' when the camera isn't allowed. */
export async function getPhoto(source: PhotoSource, quality: number): Promise<Photo | 'denied' | null> {
  // Picking from the gallery uses the system photo picker, which needs no permission.
  // A browser asks by itself.
  if (source === 'camera' && Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return 'denied';
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality, allowsEditing: false };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const bytes = Platform.OS === 'web' ? await (await fetch(asset.uri)).arrayBuffer() : await new File(asset.uri).bytes();
  return { bytes, type: asset.mimeType ?? 'image/jpeg' };
}
