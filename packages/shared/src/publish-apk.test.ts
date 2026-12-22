import { expect, it } from 'vitest';
import { isOurBuild, parseBuild } from '../../../supabase/functions/publish-apk/claims';

const run = {
  repository_id: '1503705560',
  ref: 'refs/heads/main',
  workflow_ref: 'AhmedSayedRepo/mashaweer/.github/workflows/eas-build.yml@refs/heads/main',
  event_name: 'workflow_dispatch',
};
const build = {
  app: 'shop',
  id: 'df491e5e-f99d-4ce1-9e2f-b3f0382eef90',
  version: '2.0.0',
  build: 3,
  expoUrl: 'https://expo.dev/artifacts/eas/TVtrJG9CoVKSvRUth7EMwKDVFMmlrQPZL_qjUZRkLcs.apk',
  expiresAt: '2027-01-05T16:19:09.966Z',
};

it('lets only the APK workflow on main publish', () => {
  expect(isOurBuild(run)).toBe(true);
  expect(isOurBuild({ ...run, repository_id: '1' })).toBe(false);
  expect(isOurBuild({ ...run, ref: 'refs/heads/other' })).toBe(false);
  expect(isOurBuild({ ...run, workflow_ref: 'AhmedSayedRepo/mashaweer/.github/workflows/ci.yml@refs/heads/main' })).toBe(false);
  expect(isOurBuild({ ...run, event_name: 'pull_request_target' })).toBe(false);
  expect(isOurBuild({})).toBe(false);
});

it('takes a build only as Expo describes it', () => {
  expect(parseBuild(build)).toEqual(build);
  expect(parseBuild({ ...build, app: '../x' })).toBeNull();
  expect(parseBuild({ ...build, id: '../../x' })).toBeNull();
  expect(parseBuild({ ...build, expoUrl: 'https://evil.example/x.apk' })).toBeNull();
  expect(parseBuild({ ...build, build: 0 })).toBeNull();
  expect(parseBuild({})).toBeNull();
});
