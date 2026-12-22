// What Expo will use to build an app for Android, read before a build is spent on it.
//
//   EXPO_TOKEN=... node scripts/check-android-build.mjs <shop|courier|admin-mobile> <preview|production>
//
// Read-only, and it prints no secret: names, settings and certificate fingerprints only.
// Stops the build when the signing key is not the one phones already have (Android would refuse
// to install the new APK over the old one) or when Firebase is not set up (no notifications).
import { readFileSync } from 'node:fs';

// SHA-256 of the certificate that signed the first APKs (21 December 2026). Public: every APK carries it.
const SIGNED_BY = {
  shop: '2a00b49543ac05bf9911b59f02f3432dee783f9dd58b07db5298024e8fd199d3',
  courier: '4f891dbc8bcaff3cac148b899dd37d569513a6e9dd630cc439dc60a21439455e',
};

// Built for the first time without a key to compare: pin it above once it exists.
const isPinned = (app) => app in SIGNED_BY;
// The admin app gets no notifications.
const needsFirebase = (app) => app !== 'admin-mobile';
const hasMap = (app) => app !== 'courier';

const [app, environment] = process.argv.slice(2);
const { expo } = JSON.parse(readFileSync(new URL(`../apps/${app}/app.json`, import.meta.url), 'utf8'));

const response = await fetch('https://api.expo.dev/graphql', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.EXPO_TOKEN}` },
  body: JSON.stringify({
    query: `query ($id: String!, $package: String) {
      app { byId(appId: $id) {
        environmentVariables(filterNames: ["GOOGLE_SERVICES_JSON", "GOOGLE_MAPS_API_KEY"]) { name environments visibility type }
        androidAppCredentials(filter: { applicationIdentifier: $package }) {
          googleServiceAccountKeyForFcmV1 { projectIdentifier }
          androidAppBuildCredentialsList { isDefault name androidKeystore { sha1CertificateFingerprint sha256CertificateFingerprint createdAt } }
        }
      } }
    }`,
    variables: { id: expo.extra.eas.projectId, package: expo.android.package },
  }),
});
const { data, errors } = await response.json();
if (errors) throw new Error(errors.map((e) => e.message).join('\n'));

const { environmentVariables, androidAppCredentials } = data.app.byId;
const plain = (fingerprint) => (fingerprint ?? '').replaceAll(':', '').toLowerCase();
const problems = [];

console.log(`${expo.android.package} (${environment})`);

const files = environmentVariables.filter((v) => v.name === 'GOOGLE_SERVICES_JSON');
for (const v of files) console.log(`GOOGLE_SERVICES_JSON: ${v.type}, ${v.visibility}, environments: ${v.environments?.join(', ') || 'none'}`);
const file = files.find((v) => v.environments?.some((e) => e.toLowerCase() === environment));
if (!needsFirebase(app)) console.log('Firebase: not used by this app');
else if (!file) problems.push(`GOOGLE_SERVICES_JSON is not set for the ${environment} environment`);
else if (!/file/i.test(file.type)) problems.push('GOOGLE_SERVICES_JSON is text, and must be a file');

// Not required: without the key the app shows something else instead of a map.
if (hasMap(app)) {
  const maps = environmentVariables.filter((v) => v.name === 'GOOGLE_MAPS_API_KEY');
  for (const v of maps) console.log(`GOOGLE_MAPS_API_KEY: ${v.type}, ${v.visibility}, environments: ${v.environments?.join(', ') || 'none'}`);
  const key = maps.find((v) => v.environments?.some((e) => e.toLowerCase() === environment));
  if (!key) console.log(`::warning::${app}: no GOOGLE_MAPS_API_KEY for the ${environment} environment, so this build has no maps`);
  // An update made without seeing the key gets another runtime version and never reaches this APK (app.config.js).
  else if (/secret/i.test(key.visibility)) problems.push('GOOGLE_MAPS_API_KEY is Secret, and must be Sensitive so that updates can see it');
}

const fcm = androidAppCredentials.map((c) => c.googleServiceAccountKeyForFcmV1).find(Boolean);
console.log(`FCM V1 key: ${fcm ? `Firebase project ${fcm.projectIdentifier}` : 'none'}`);
if (!fcm && needsFirebase(app)) problems.push('No FCM V1 service account key in Credentials');

const keys = androidAppCredentials.flatMap((c) => c.androidAppBuildCredentialsList);
for (const k of keys) {
  console.log(`Signing key "${k.name}"${k.isDefault ? ' (default)' : ''}: ${plain(k.androidKeystore?.sha256CertificateFingerprint)}, added ${k.androidKeystore?.createdAt}`);
  // The form Google Cloud asks for when a Maps key is restricted to the app.
  console.log(`  SHA-1 ${k.androidKeystore?.sha1CertificateFingerprint}`);
}
const signing = plain(keys.find((k) => k.isDefault)?.androidKeystore?.sha256CertificateFingerprint);
if (!isPinned(app)) console.log(`::warning::${app}: its signing key is not pinned in this script yet`);
else if (!signing) problems.push('No default signing key: the build would make a new one');
else if (signing !== SIGNED_BY[app]) problems.push('The signing key is not the one the installed APKs were signed with');

for (const p of problems) console.log(`::error::${app}: ${p}`);
process.exit(problems.length ? 1 : 0);
