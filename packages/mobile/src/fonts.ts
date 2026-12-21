import {
  ReadexPro_400Regular,
  ReadexPro_500Medium,
  ReadexPro_600SemiBold,
  ReadexPro_700Bold,
  useFonts,
} from '@expo-google-fonts/readex-pro';

/** Loads Readex Pro. Returns true once the fonts are ready, or if they failed (the app then falls back to the system font). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({ ReadexPro_400Regular, ReadexPro_500Medium, ReadexPro_600SemiBold, ReadexPro_700Bold });
  return loaded || !!error;
}
