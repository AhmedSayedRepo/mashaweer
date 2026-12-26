// Adds Firebase (needed for push notifications on Android) when the build has it.
// GOOGLE_SERVICES_JSON is a file variable on expo.dev (project > Environment variables),
// so the file never sits in the repository.
// A build for the store must talk to the production project, whose address lives on expo.dev.
if (process.env.EAS_BUILD_PROFILE === 'production' && /^$|xsruopliktoktcixeeqe/.test(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '')) {
  throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY of the production project in the production environment on expo.dev');
}

// The APK workflow sets APK_BUILD to the number the file will get, so each APK has its own version
// name (1.1.0 becomes 1.1.15). Updates over the air follow runtimeVersion in app.json instead: raise it
// by hand when the native code changes, so an older APK never gets JavaScript it cannot run.
module.exports = ({ config }) => ({
  ...config,
  version: process.env.APK_BUILD ? config.version.replace(/\d+$/, process.env.APK_BUILD) : config.version,
  android: {
    ...config.android,
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
});
