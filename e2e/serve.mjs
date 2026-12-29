// Serves the browser builds of the apps, and the landing pages pointed at the local Supabase.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

function serve(port, dir, fallback, edit = (html) => html) {
  createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const send = async (file) => {
      let body = await readFile(join(dir, file));
      if (file.endsWith('.html')) body = edit(body.toString());
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    };
    await (extname(path) ? send(path).catch(() => res.writeHead(404).end()) : send(typeof fallback === 'string' ? fallback : fallback(path)));
  }).listen(port, '127.0.0.1');
}

const root = new URL('.', import.meta.url).pathname;
serve(4601, join(root, '.work/shop'), 'index.html');
serve(4602, join(root, '.work/courier'), 'index.html');
serve(4605, join(root, '.work/admin-mobile'), 'index.html');
serve(4604, join(root, '../apps/landing/public'), (path) => (path === '/' ? 'index.html' : path.startsWith('/get/') ? 'get.html' : path.startsWith('/l/') ? 'location.html' : 'track.html'), (html) =>
  html
    .replace(/const SUPABASE_URL = '[^']*'/, `const SUPABASE_URL = '${process.env.API_URL}'`)
    .replace(/const SUPABASE_KEY = '[^']*'/, `const SUPABASE_KEY = '${process.env.PUBLISHABLE_KEY}'`),
);
