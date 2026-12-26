// Puts the APK just built on GitHub on the landing page (supabase/functions/publish-apk).
// Run by .github/workflows/eas-build.yml on main: node scripts/publish-apk.mjs <app> <file.apk> <version> <build>
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const FUNCTION = 'https://xsruopliktoktcixeeqe.supabase.co/functions/v1/publish-apk';
const [app, file, version, code] = process.argv.slice(2);
const build = {
  app,
  id: randomUUID(),
  version,
  build: Number(code),
  // The function asks for these two and uses them only for a file it did not store, which this
  // script never publishes: an APK built here has no other copy to link to.
  expoUrl: 'https://expo.dev/artifacts/eas/built-on-github.apk',
  expiresAt: new Date().toISOString(),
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

const bytes = await readFile(file);
const mb = (bytes.byteLength / 1024 / 1024).toFixed(1);
const { url } = await call({ step: 'upload' });
const put = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/vnd.android.package-archive', 'x-upsert': 'true' }, body: bytes });
// Storage on the free plan takes files up to 50 MB. The list keeps the version before.
if (!put.ok) throw new Error(`${app} is ${mb} MB and our storage refused it (${put.status} ${(await put.text()).slice(0, 200)}).`);
const done = await call({ step: 'publish', stored: true });
// The run's log is public, and the admin app is offered to admins only: its address is in the dashboard.
console.log(`${app} ${build.version} (${build.build}), ${mb} MB${app === 'admin-mobile' ? '' : `: ${done.url}`}`);
