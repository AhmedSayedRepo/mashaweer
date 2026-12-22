/** What GitHub signs about the workflow run that is calling (docs.github.com, "OpenID Connect reference"). */
export type Claims = Record<string, unknown>;

export const ISSUER = 'https://token.actions.githubusercontent.com';
export const AUDIENCE = 'mashaweer-publish-apk';
const REPOSITORY_ID = '1503705560'; // AhmedSayedRepo/mashaweer. The number stays with the repository, a name can be taken over.
const WORKFLOW = '/.github/workflows/eas-build.yml@refs/heads/main';

/** Only the APK workflow, as it is on main and building main, may say what people download. */
export function isOurBuild(c: Claims): boolean {
  return (
    c.repository_id === REPOSITORY_ID &&
    c.ref === 'refs/heads/main' &&
    typeof c.workflow_ref === 'string' &&
    c.workflow_ref.endsWith(WORKFLOW) &&
    (c.event_name === 'workflow_dispatch' || c.event_name === 'push')
  );
}

export type Build = { app: string; id: string; version: string; build: number; expoUrl: string; expiresAt: string };

/** The build as the workflow describes it, or null when any part is not what it should be. */
export function parseBuild(b: Record<string, unknown>): Build | null {
  const ok =
    typeof b.app === 'string' && ['shop', 'courier', 'admin-mobile'].includes(b.app) &&
    typeof b.id === 'string' && /^[0-9a-f-]{36}$/.test(b.id) &&
    typeof b.version === 'string' && /^[\w.-]{1,40}$/.test(b.version) &&
    Number.isInteger(b.build) && (b.build as number) > 0 &&
    typeof b.expoUrl === 'string' && /^https:\/\/expo\.dev\/artifacts\/eas\/[\w-]+\.apk$/.test(b.expoUrl) &&
    typeof b.expiresAt === 'string' && !Number.isNaN(Date.parse(b.expiresAt));
  return ok ? (b as Build) : null;
}
