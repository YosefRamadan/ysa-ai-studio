import { BRAND_ASSETS, LOGO_VARIANTS } from './BrandAssets';
import type { LogoVariant } from './BrandAssets';

export type BrandThemeMode = 'dark' | 'light';

/**
 * Dynamic lookup of active brand assets.
 * The Theme layer queries this registry to pick the logo variant that
 * matches the active surface and accessibility mode.
 */
export class BrandRegistry {
  private readonly assets = new Map<LogoVariant, string>();

  constructor(initial: Partial<Record<LogoVariant, string>> = BRAND_ASSETS) {
    for (const variant of LOGO_VARIANTS) {
      const markup = initial[variant];
      if (markup !== undefined) this.register(variant, markup);
    }
  }

  register(variant: LogoVariant, svgMarkup: string): void {
    if (!LOGO_VARIANTS.includes(variant)) {
      throw new Error(`Unknown logo variant "${String(variant)}".`);
    }
    if (!svgMarkup.trim().startsWith('<svg')) {
      throw new Error(`Logo variant "${variant}" must be valid SVG markup.`);
    }
    this.assets.set(variant, svgMarkup);
  }

  resolve(variant: LogoVariant): string {
    const markup = this.assets.get(variant);
    if (!markup) throw new Error(`Logo variant "${variant}" is not registered.`);
    return markup;
  }

  has(variant: LogoVariant): boolean {
    return this.assets.has(variant);
  }

  list(): LogoVariant[] {
    return [...this.assets.keys()];
  }

  /**
   * Resolution rule:
   *  - high contrast always wins -> single-ink monochrome mark
   *  - light surface -> inverse (graphite) lockup
   *  - dark surface -> primary lockup
   */
  resolveLogoForTheme(theme: BrandThemeMode, highContrast = false): string {
    if (highContrast) return this.resolve('logoMonochrome');
    return this.resolve(theme === 'light' ? 'logoInverse' : 'logoPrimary');
  }
}

export const brandRegistryInstance = new BrandRegistry();
