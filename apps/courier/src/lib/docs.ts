import { getSupabase } from '@mashaweer/mobile';
import { errorMessageAr, tr } from '@mashaweer/shared';
import { type PhotoSource, getPhoto } from './photo';

export type DocKind = 'national_id' | 'license';
export type DocSource = PhotoSource;

/**
 * Takes or picks a photo of the courier's ID or licence, uploads it to their private folder
 * and saves it on their record. Returns an error message, or null when it worked or was cancelled.
 */
export async function pickAndUploadDoc(kind: DocKind, source: DocSource): Promise<string | null> {
  const photo = await getPhoto(source, 0.6);
  if (photo === 'denied') return tr('محتاجين إذن الكاميرا عشان تصوّر الورقة.');
  if (!photo) return null;

  const supabase = getSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return errorMessageAr({ message: 'not_signed_in' });

  const path = `${auth.user.id}/${kind}-${Date.now()}.${photo.type === 'image/png' ? 'png' : 'jpg'}`;
  const { error: upErr } = await supabase.storage.from('courier-docs').upload(path, photo.bytes, { contentType: photo.type, upsert: false });
  if (upErr) return tr('الصورة ما اترفعتش. اتأكد من النت وجرّب تاني.');

  const { error } = await supabase.rpc('set_my_courier_doc', { p_kind: kind, p_path: path });
  return error ? errorMessageAr(error) : null;
}
