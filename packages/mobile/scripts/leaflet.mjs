// Copies Leaflet into a string, so the map inside the apps opens without fetching code from the internet.
// Run after changing the leaflet version: pnpm --filter @mashaweer/mobile leaflet
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const read = (file) => readFile(require.resolve(`leaflet/dist/${file}`), 'utf8');
const js = (await read('leaflet.js')).replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '').replaceAll('</script', '<\\/script');
const css = await read('leaflet.css');
await writeFile(
  new URL('../src/map/leaflet.generated.ts', import.meta.url),
  `// Made by scripts/leaflet.mjs from the leaflet package. Don't edit.\n/* eslint-disable */\nexport const LEAFLET_JS: string = ${JSON.stringify(js)};\nexport const LEAFLET_CSS: string = ${JSON.stringify(css)};\n`,
);
