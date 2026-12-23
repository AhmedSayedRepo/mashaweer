import { Linking, Platform } from 'react-native';
import { askSheet } from './AskSheet';
import { allowOnPress } from './permission-step';

type Picker = {
  getCameraPermissionsAsync: () => Promise<{ granted: boolean; canAskAgain: boolean }>;
  requestCameraPermissionsAsync: () => Promise<{ granted: boolean }>;
};

/** True when the camera may open. expo-image-picker is passed in: not every app has its native part. A browser asks by itself. */
export async function allowCamera(picker: Picker): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  return allowOnPress({
    get: () => picker.getCameraPermissionsAsync(),
    request: () => picker.requestCameraPermissionsAsync(),
    settings: async () => {
      const yes = await askSheet({
        icon: 'camera-off',
        title: 'الكاميرا مقفولة لمشاوير',
        lines: ['الموبايل مابقاش بيسأل عن الإذن، فلازم تفتحه بنفسك.', 'من إعدادات التطبيق افتح «الأذونات»، وبعدها «الكاميرا»، واختار «السماح»، وارجع هنا.'],
        ok: 'افتح الإعدادات',
      });
      if (yes) await Linking.openSettings();
    },
  });
}
