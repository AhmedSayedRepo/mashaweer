// A build for the store must talk to the production project, whose address lives on expo.dev.
if (process.env.EAS_BUILD_PROFILE === 'production' && /^$|xsruopliktoktcixeeqe/.test(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '')) {
  throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY of the production project in the production environment on expo.dev');
}

module.exports = ({ config }) => ({
  ...config,
});
