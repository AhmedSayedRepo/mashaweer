// Adds Firebase (needed for push notifications on Android) when the build has it.
// GOOGLE_SERVICES_JSON is a file variable on expo.dev (project > Environment variables),
// so the file never sits in the repository.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
});
