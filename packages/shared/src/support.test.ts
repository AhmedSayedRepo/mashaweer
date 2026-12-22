/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ERROR_MESSAGES_AR } from './errors';
import { latinDigits, monthAr, TICKET_KIND_AR } from './support';

it('monthAr names the month', () => {
  expect(monthAr('2026-12-01')).toBe('ديسمبر 2026');
});

it('latinDigits reads what an Arabic keyboard types', () => {
  expect(latinDigits('١٢٣٤')).toBe('1234');
  expect(latinDigits(' 12 3٤')).toBe('1234');
});

describe('texts for the database', () => {
  const dir = new URL('../../../supabase/migrations/', import.meta.url);
  const sql = readdirSync(dir).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');

  it('has a message for every error the database raises', () => {
    const codes = [...sql.matchAll(/raise exception '(\w+)'/g)].map((m) => m[1]!);
    expect([...new Set(codes)].filter((c) => !ERROR_MESSAGES_AR[c])).toEqual([]);
  });

  it('has a name for every kind of ticket', () => {
    const kinds = sql.match(/kind text not null check \(kind in \(([^)]+)\)/)![1]!.match(/\w+/g)!;
    expect(Object.keys(TICKET_KIND_AR).sort()).toEqual([...kinds].sort());
  });
});
