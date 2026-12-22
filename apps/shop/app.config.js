// Native settings that come from expo.dev environment variables, so nothing secret sits in the repo:
//
// GOOGLE_SERVICES_JSON  (file)    Firebase config, needed for push notifications on Android.
// GOOGLE_MAPS_API_KEY   (string)  Google Maps key for the Android map (Maps SDK for Android).
//                                 Without it the APK shows the "open in Google Maps" fallback
//                                 instead of a map: a map with no key closes the app.
//
// The runtime version carries "-maps" when the key is built in, so an over-the-air update made
// with the key never reaches an APK that was built without it.
const mapsKey = process.env.GOOGLE_MAPS_API_KEY || '';

module.exports = ({ config }) => ({
  ...config,
  runtimeVersion: mapsKey ? `${config.version}-maps` : config.version,
  android: {
    ...config.android,
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
  plugins: [...(config.plugins ?? []), ...(mapsKey ? [['react-native-maps', { androidGoogleMapsApiKey: mapsKey }]] : [])],
  extra: { ...config.extra, googleMaps: Boolean(mapsKey) },
});
