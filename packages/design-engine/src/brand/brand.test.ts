import { describe, expect, it } from 'vitest';
import {
  BRAND_ASSETS,
  BRAND_COLORS,
  BRAND_GEOMETRY,
  BRAND_MANIFEST,
  BRAND_METADATA,
  LOGO_VARIANTS,
  BrandRegistry,
  brandRegistryInstance,
  renderSymbolSvg,
} from './index';

describe('brand assets', () => {
  it('exposes the four official colors and forbids pure black/white', () => {
    expect(BRAND_COLORS).toEqual({
      softWhite: '#F5F5F7',
      graphite: '#1A1A1D',
      obsidian: '#0C0C0E',
      electricViolet: '#7C5CFF',
    });
    for (const color of Object.values(BRAND_COLORS)) {
      expect(color.toLowerCase()).not.toBe('#000000');
      expect(color.toLowerCase()).not.toBe('#ffffff');
    }
  });

  it('defines the symbol from exactly four polygons on the 100x100 grid', () => {
    expect(BRAND_GEOMETRY.viewBox).toBe('0 0 100 100');
    expect(BRAND_GEOMETRY.polygons).toHaveLength(4);
    expect(BRAND_GEOMETRY.polygons.map((polygon) => polygon.id)).toEqual([
      'pillar',
      'diagonal-top',
      'diagonal-middle',
      'diagonal-bottom',
    ]);
    expect(BRAND_GEOMETRY.angleDegrees).toBe(31);
    expect(BRAND_GEOMETRY.gapRatio).toBe(0.6);
  });

  it('renders every official variant as SVG markup with no pure black or white', () => {
    for (const variant of LOGO_VARIANTS) {
      const markup = BRAND_ASSETS[variant];
      expect(markup.startsWith('<svg')).toBe(true);
      expect(markup.endsWith('</svg>')).toBe(true);
      expect(markup.toLowerCase()).not.toContain('#000000');
      expect(markup.toLowerCase()).not.toContain('#ffffff');
    }
    expect(BRAND_ASSETS.icon.match(/<polygon/g)).toHaveLength(4);
    expect(BRAND_ASSETS.logoPrimary).toContain('transform="translate(80 6)"');
    expect(BRAND_ASSETS.logoHorizontal).toContain('translate(0 12) scale(0.76)');
    expect(BRAND_ASSETS.logoMonochrome).toContain('fill="currentColor"');
  });

  it('renders the bare symbol with a custom accent', () => {
    const markup = renderSymbolSvg({ fill: '#111111', accentFill: '#7C5CFF' });
    expect(markup.match(/<polygon/g)).toHaveLength(4);
    expect(markup).toContain('fill="#7C5CFF"');
    expect(markup).toContain('fill="#111111"');
  });
});

describe('BrandRegistry', () => {
  it('resolves the logo variant from theme mode and contrast preference', () => {
    const registry = brandRegistryInstance;
    expect(registry.resolveLogoForTheme('dark', false)).toBe(BRAND_ASSETS.logoPrimary);
    expect(registry.resolveLogoForTheme('light', false)).toBe(BRAND_ASSETS.logoInverse);
    expect(registry.resolveLogoForTheme('dark', true)).toBe(BRAND_ASSETS.logoMonochrome);
    expect(registry.resolveLogoForTheme('light', true)).toBe(BRAND_ASSETS.logoMonochrome);
  });

  it('supports registering and resolving custom variants', () => {
    const registry = new BrandRegistry({ icon: BRAND_ASSETS.icon });
    expect(registry.list()).toEqual(['icon']);
    expect(() => registry.resolve('wordmark')).toThrow(/not registered/);
    registry.register('wordmark', BRAND_ASSETS.wordmark);
    expect(registry.resolve('wordmark')).toBe(BRAND_ASSETS.wordmark);
    expect(() => registry.register('wordmark', 'not svg')).toThrow(/valid SVG/);
    expect(() => registry.register('bogus' as never, '<svg></svg>')).toThrow(/Unknown logo/);
  });
});

describe('brand manifest and metadata', () => {
  it('provides complete PWA metadata and brand guidance', () => {
    expect(BRAND_MANIFEST.name).toBe('YSA STUDIO');
    expect(BRAND_MANIFEST.theme_color).toBe(BRAND_COLORS.obsidian);
    expect(BRAND_MANIFEST.icons.length).toBeGreaterThan(0);
    expect(BRAND_METADATA.colors).toBe(BRAND_COLORS);
    expect(BRAND_METADATA.guidelines.donts.join(' ')).toContain('#000000');
    expect(Object.isFrozen(BRAND_METADATA)).toBe(true);
  });
});
