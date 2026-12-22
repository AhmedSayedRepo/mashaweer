import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/**
 * On Android the map is Google Maps, which needs an API key built into the APK: without one the
 * app closes as soon as a map opens. Expo Go brings its own key; an APK has one only when it was
 * built with GOOGLE_MAPS_API_KEY (see the app's app.config.js). Without it, show something else.
 */
export const mapsAvailable =
  Platform.OS !== 'android' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
  Constants.expoConfig?.extra?.googleMaps === true;
