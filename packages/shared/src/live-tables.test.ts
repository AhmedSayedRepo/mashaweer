/// <reference types="node" />
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../..', import.meta.url));

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name.startsWith('.') || name === 'dist') return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });

/** The tables the database sends changes of. */
const published = new Set(
  readdirSync(join(root, 'supabase/migrations'))
    .flatMap((f) => [...readFileSync(join(root, 'supabase/migrations', f), 'utf8').matchAll(/alter publication supabase_realtime add table ([^;']+)/g)])
    .flatMap((m) => m[1]!.split(',').map((t) => t.trim().replace('public.', ''))),
);

describe('live lists', () => {
  // Realtime refuses the whole channel when one of its tables is not published, without an error on the
  // channel itself: the screen then only updates when it asks again.
  it('watch only tables the database publishes', () => {
    expect(published).toContain('orders');
    const wrong = files(join(root, 'apps')).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/tables: \[([^\]]*)\]/g)]
        .flatMap((m) => [...m[1]!.matchAll(/'([a-z_]+)'/g)].map((t) => t[1]!))
        .filter((table) => !published.has(table))
        .map((table) => `${file.slice(root.length)}: ${table}`),
    );
    expect(wrong).toEqual([]);
  });
});
