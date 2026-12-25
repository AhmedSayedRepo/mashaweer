// Puts a new APK on the landing page. The APK workflow on GitHub calls it after a build, twice:
//   step "upload"  -> an address to upload the file to, in our own storage;
//   step "publish" -> the file is there (stored: true), or it was too big and stays on Expo for two weeks.
//
// There is no secret to keep: GitHub signs a short-lived token about the run that is calling, and
// claims.ts accepts only the APK workflow on main. Deployed with verify_jwt off for that reason.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6';
import { AUDIENCE, ISSUER, isOurBuild, parseBuild } from './claims.ts';

const KEYS = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));
const KEEP = 2;
// The file saved on the phone carries the app's own name, as in apps/*/app.json.
const FILE_NAMES: Record<string, string> = { shop: 'مشاوير للمحلات', courier: 'مشاوير طيار', 'admin-mobile': 'مشاوير أدمن' };

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return answer(405, { error: 'method not allowed' });
  try {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    const { payload } = await jwtVerify(token, KEYS, { issuer: ISSUER, audience: AUDIENCE, algorithms: ['RS256'] });
    if (!isOurBuild(payload)) throw new Error('not our build');
  } catch {
    return answer(401, { error: 'only the APK workflow on main can publish' });
  }

  const body = await req.json().catch(() => ({}));
  const b = parseBuild(body);
  if (!b) return answer(400, { error: 'bad build' });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const files = db.storage.from('apks');
  const path = `${b.app}/${b.id}.apk`;

  if (body.step === 'upload') {
    const { data, error } = await files.createSignedUploadUrl(path, { upsert: true });
    return error ? answer(500, { error: error.message }) : answer(200, { url: data.signedUrl });
  }
  if (body.step !== 'publish') return answer(400, { error: 'bad step' });

  const { data: list, error: listError } = await files.list(b.app, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });
  if (listError) return answer(500, { error: listError.message });
  const file = list.find((f) => f.name === `${b.id}.apk`);
  if (body.stored && !file) return answer(409, { error: 'the file is not there' });
  const url = body.stored ? files.getPublicUrl(path, { download: `${FILE_NAMES[b.app]}.apk` }).data.publicUrl : b.expoUrl;
  const { error } = await db.from('app_releases').insert({
    app: b.app,
    version: b.version,
    build: b.build,
    url,
    size_bytes: body.stored ? (file!.metadata?.size ?? null) : null,
    expires_at: body.stored ? null : b.expiresAt,
  });
  if (error) return answer(500, { error: error.message });

  // The one before stays for whoever is downloading it now.
  const old = list.slice(KEEP).map((f) => `${b.app}/${f.name}`);
  if (body.stored && old.length) await files.remove(old);
  return answer(200, { url });
});
