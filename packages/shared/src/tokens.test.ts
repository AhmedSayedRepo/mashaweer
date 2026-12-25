import { describe, expect, it } from 'vitest';
import { color, cssVariables, schemeFor, shadow, themes } from './tokens';

describe('cssVariables', () => {
  it('emits every colour as a kebab-case custom property', () => {
    const css = cssVariables();
    expect(css.startsWith(':root{')).toBe(true);
    expect(css).toContain(`--color-sign: ${color.sign};`);
    expect(css).toContain(`--color-sign-deep: ${color.signDeep};`);
    expect(css).toContain('--space-4: 16px;');
    expect(css).toContain(`--shadow-card: ${shadow.card};`);
    expect(css).toContain('--text-md: 0.875rem;');
    expect(css).toContain(':root[data-theme=dark]{');
    expect(css).toContain(`--color-accent: ${themes.dark.colors.accent};`);
  });
});

describe('schemeFor', () => {
  it('is night glass in the phone dark mode, and by itself at night', () => {
    expect(schemeFor('light', 12)).toBe('light');
    expect(schemeFor('dark', 12)).toBe('dark');
    expect(schemeFor('light', 19)).toBe('dark');
    expect(schemeFor(null, 5)).toBe('dark');
    expect(schemeFor(null, 6)).toBe('light');
  });
});
