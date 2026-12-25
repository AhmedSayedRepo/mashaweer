import { XLSX_MIME } from '@mashaweer/shared';
import { Directory } from 'expo-file-system';
import { Platform } from 'react-native';

/**
 * Saves an Excel file where the admin chooses (the browser build downloads it). False when they
 * closed the folder picker. Uses only what the installed app already has, so no new APK is needed.
 */
export async function saveXlsx(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<boolean> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([bytes], { type: XLSX_MIME }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    // Not at once: the browser is still reading it.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  }
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (/cancel/i.test(String(e))) return false;
    throw e;
  }
  await folder.createFile(name, XLSX_MIME).write(bytes);
  return true;
}
