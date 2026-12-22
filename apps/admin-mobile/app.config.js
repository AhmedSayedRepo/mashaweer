// Native settings that come from expo.dev environment variables, so nothing secret sits in the repo:
//
// GOOGLE_MAPS_API_KEY   (string)  Google Maps key for the Android map (Maps SDK for Android).
//                                 Without it the APK shows a line of text instead of the map:
//                                 a map with no key closes the app.
//
// The runtime version carries "-maps" when the key is built in, so an over-the-air update made
// with the key never reaches an APK that was built without it.
const mapsKey = process.env.GOOGLE_MAPS_API_KEY || '';

// A build for the store must talk to the production project, whose address lives on expo.dev.
if (process.env.EAS_BUILD_PROFILE === 'production' && /^$|xsruopliktoktcixeeqe/.test(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '')) {
  throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY of the production project in the production environment on expo.dev');
}

module.exports = ({ config }) => ({
  ...config,
  runtimeVersion: mapsKey ? `${config.version}-maps` : config.version,
  plugins: [...(config.plugins ?? []), ...(mapsKey ? [['react-native-maps', { androidGoogleMapsApiKey: mapsKey }]] : [])],
  extra: { ...config.extra, googleMaps: Boolean(mapsKey) },
});
