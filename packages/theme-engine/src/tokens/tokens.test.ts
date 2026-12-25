import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CONTRAST_THRESHOLDS,
  DEFAULT_THEMES,
  THEME_MODES,
  contrastRatio,
  parseHexColor,
  renderThemeCss,
  toKebabCase,
  tokenToCssVariables,
} from '../index';
import type { ThemeTokens } from '../index';

const HEX = /^#[0-9a-fA-F]{6}$/;

function textColors(theme: ThemeTokens): Array<[string, string]> {
  const c = theme.colors;
  return [
    ['text', c.text],
    ['textMuted', c.textMuted],
    ['textSubtle', c.textSubtle],
    ['accentText', c.accentText],
  ];
}

describe.each(THEME_MODES.map((mode) => [mode, DEFAULT_THEMES[mode]] as const))(
  'theme tokens: %s',
  (_mode, theme) => {
    const c = theme.colors;

    it('uses valid hex colors and never pure black or pure white', () => {
      for (const [name, value] of Object.entries(c)) {
        if (value.startsWith('#')) {
          expect(value, `${name} must be #RRGGBB`).toMatch(HEX);
          expect(value.toLowerCase(), `${name} must not be pure black/white`).not.toBe('#000000');
          expect(value.toLowerCase(), `${name} must not be pure black/white`).not.toBe('#ffffff');
        }
      }
      expect(parseHexColor(c.bg).r).toBeGreaterThanOrEqual(0);
    });

    it('meets WCAG AA (4.5:1) for every text color on every readable surface', () => {
      const surfaces = [c.bg, c.bgElevated, c.surface, c.surfaceStrong];
      for (const [name, color] of textColors(theme)) {
        for (const surface of surfaces) {
          const ratio = contrastRatio(color, surface);
          expect(
            ratio,
            `${theme.id}: ${name} (${color}) on ${surface} = ${ratio.toFixed(2)}`,
          ).toBeGreaterThanOrEqual(CONTRAST_THRESHOLDS.bodyText);
        }
      }
    });

    it('meets WCAG AA for text on filled accent surfaces and status colors', () => {
      expect(contrastRatio(c.onAccent, c.accentFill)).toBeGreaterThanOrEqual(4.5);
      for (const status of [c.success, c.warning, c.danger]) {
        expect(contrastRatio(status, c.bg)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('keeps focus indicators and brand graphics visible (>= 3:1)', () => {
      expect(contrastRatio(c.focusRing, c.bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(c.focusRing, c.surface)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(c.accent, c.bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(c.focusRing, c.bgElevated)).toBeGreaterThanOrEqual(3);
    });
  },
);

describe('theme css generation', () => {
  it('maps tokens to predictable custom properties', () => {
    const vars = tokenToCssVariables(DEFAULT_THEMES.obsidian);
    expect(vars['--ysa-color-bg']).toBe('#0C0C0E');
    expect(vars['--ysa-color-text-muted']).toBe('#ABABB8');
    expect(vars['--ysa-font-display']).toContain('Instrument Serif');
    expect(vars['--ysa-font-display']).toContain('Noto Naskh Arabic');
    expect(vars['--ysa-size-display']).toContain('clamp(');
    expect(vars['--ysa-space-5']).toBe('34px');
    expect(vars['--ysa-radius-md']).toBe('13px');
    expect(vars['--ysa-duration-reveal']).toBe('600ms');
    expect(vars['--ysa-ease-out']).toBe('cubic-bezier(0.16, 1, 0.3, 1)');
    expect(vars['--ysa-glow-accent']).toContain('rgba(124, 92, 255');
    expect(vars['--ysa-glow-accent-strong']).toContain('rgba(124, 92, 255');
    expect(tokenToCssVariables(DEFAULT_THEMES.slate)['--ysa-glow-accent-strong']).toContain(
      'rgba(91, 63, 224',
    );
    expect(vars['--ysa-z-nav']).toBe('40');
    // The custom cursor must stay visible above the boot ident and overlays
    // (hiding the native cursor without showing the custom one is a lost pointer).
    expect(Number(vars['--ysa-z-cursor'])).toBeGreaterThan(Number(vars['--ysa-z-boot']));
    expect(Number(vars['--ysa-z-cursor'])).toBeLessThan(Number(vars['--ysa-z-skip']));
    expect(toKebabCase('sceneHorizon')).toBe('scene-horizon');
  });

  it('renders scoped selectors for both themes and shared tokens on :root', () => {
    const css = renderThemeCss();
    expect(css).toContain(':root {');
    expect(css).toContain(":root[data-theme='obsidian']");
    expect(css).toContain(":root[data-theme='slate']");
    expect(css).toContain('color-scheme: dark;');
    expect(css).toContain('color-scheme: light;');
    expect(css).toContain('--ysa-color-bg: #0C0C0E;');
    expect(css).toContain('--ysa-color-bg: #E8E8ED;');
    expect(css).toContain('--ysa-glow-accent-strong:');
    expect(css).toContain('--ysa-duration-scene: 1100ms;');
    expect(css.indexOf('--ysa-duration-scene')).toBeLessThan(
      css.indexOf(":root[data-theme='slate']"),
    );
  });

  it('keeps the generated app stylesheet in sync with the token source', () => {
    const generatedPath = fileURLToPath(
      new URL('../../../../apps/web/src/styles/tokens.generated.css', import.meta.url),
    );
    const onDisk = readFileSync(generatedPath, 'utf8');
    expect(onDisk).toBe(renderThemeCss());
  });
});
