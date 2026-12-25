import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => ({ text: null as string | null, broken: false }));

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  File: class {
    get exists() {
      return disk.text !== null;
    }
    textSync() {
      return disk.text;
    }
    writeSync(value: string) {
      if (disk.broken) throw new Error('full');
      disk.text = value;
    }
  },
}));

import { saveLook, savedLook } from './look';

beforeEach(() => {
  disk.text = null;
  disk.broken = false;
});

describe('the look picked in settings', () => {
  it('is automatic until one is picked', () => expect(savedLook()).toBe('auto'));

  it('is kept', () => {
    expect(saveLook('dark')).toBe(true);
    expect(savedLook()).toBe('dark');
    saveLook('light');
    expect(savedLook()).toBe('light');
    saveLook('auto');
    expect(savedLook()).toBe('auto');
  });

  it('falls back to automatic for anything else in the file', () => {
    disk.text = 'blue';
    expect(savedLook()).toBe('auto');
  });

  it('says when it could not be kept', () => {
    disk.broken = true;
    expect(saveLook('dark')).toBe(false);
  });
});
