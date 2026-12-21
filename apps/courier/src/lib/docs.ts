import { getSupabase } from '@mashaweer/mobile';
import { errorMessageAr } from '@mashaweer/shared';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export type DocKind = 'national_id' | 'license';
export type DocSource = 'camera' | 'library';

/**
 * Takes or picks a photo of the courier's ID or licence, uploads it to their private folder
 * and saves it on their record. Returns an error message, or null when it worked or was cancelled.
 */
export async function pickAndUploadDoc(kind: DocKind, source: DocSource): Promise<string | null> {
  const permission =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return source === 'camera' ? 'محتاجين إذن الكاميرا عشان تصوّر الورقة.' : 'محتاجين إذن الصور عشان تختار الصورة.';
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: false };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;

  const supabase = getSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return errorMessageAr({ message: 'not_signed_in' });

  const asset = result.assets[0];
  const ext = asset.mimeType === 'image/png' ? 'png' : 'jpg';
  const path = `${auth.user.id}/${kind}-${Date.now()}.${ext}`;
  const bytes = await new File(asset.uri).bytes();
  const { error: upErr } = await supabase.storage
    .from('courier-docs')
    .upload(path, bytes, { contentType: asset.mimeType ?? 'image/jpeg', upsert: false });
  if (upErr) return 'الصورة ما اترفعتش. اتأكد من النت وجرّب تاني.';

  const { error } = await supabase.rpc('set_my_courier_doc', { p_kind: kind, p_path: path });
  return error ? errorMessageAr(error) : null;
}
