// Puts the APK that eas-cli just built on the landing page (supabase/functions/publish-apk).
// Run by .github/workflows/eas-build.yml on main: node scripts/publish-apk.mjs <app> <build.json>
import { readFile } from 'node:fs/promises';

const FUNCTION = 'https://xsruopliktoktcixeeqe.supabase.co/functions/v1/publish-apk';
const [app, file] = process.argv.slice(2);
const out = JSON.parse(await readFile(file, 'utf8'));
const b = Array.isArray(out) ? out[0] : out;
const build = {
  app,
  id: b.id,
  version: b.appVersion,
  build: Number(b.appBuildVersion),
  expoUrl: b.artifacts?.applicationArchiveUrl ?? b.artifacts?.buildUrl,
  expiresAt: b.expirationDate,
};

/** GitHub's word that this is this workflow, for five minutes. */
async function token() {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret } = process.env;
  const res = await fetch(`${url}&audience=mashaweer-publish-apk`, { headers: { authorization: `Bearer ${secret}` } });
  if (!res.ok) throw new Error(`GitHub gave no token: ${res.status}`);
  return (await res.json()).value;
}

async function call(body) {
  const res = await fetch(FUNCTION, {
    method: 'POST',
    headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ...build, ...body }),
  });
  if (!res.ok) throw new Error(`publish-apk ${body.step}: ${res.status} ${await res.text()}`);
  return res.json();
}

const apk = await fetch(build.expoUrl);
if (!apk.ok) throw new Error(`The APK did not download from Expo: ${apk.status}`);
const bytes = await apk.arrayBuffer();
const mb = (bytes.byteLength / 1024 / 1024).toFixed(1);
const { url } = await call({ step: 'upload' });
const put = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/vnd.android.package-archive', 'x-upsert': 'true' }, body: bytes });
// Storage on the free plan takes files up to 50 MB.
if (!put.ok) console.log(`::warning::${app} is ${mb} MB and our storage refused it (${put.status} ${(await put.text()).slice(0, 200)}). The page links to Expo, which deletes the file on ${build.expiresAt}.`);
const done = await call({ step: 'publish', stored: put.ok });
console.log(`${app} ${build.version} (${build.build}), ${mb} MB: ${done.url}`);
