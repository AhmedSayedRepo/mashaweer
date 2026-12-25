import { describe, expect, it } from 'vitest';
import { color, cssVariables, shadow } from './tokens';

describe('cssVariables', () => {
  it('emits every colour as a kebab-case custom property', () => {
    const css = cssVariables();
    expect(css.startsWith(':root{')).toBe(true);
    expect(css).toContain(`--color-sign: ${color.sign};`);
    expect(css).toContain(`--color-sign-deep: ${color.signDeep};`);
    expect(css).toContain('--space-4: 16px;');
    expect(css).toContain(`--shadow-card: ${shadow.card};`);
    expect(css).toContain('--text-md: 0.875rem;');
  });
});
