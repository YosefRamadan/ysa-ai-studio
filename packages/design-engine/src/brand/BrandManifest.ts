import { BRAND_COLORS } from './BrandAssets';

export interface BrandManifestIcon {
  readonly src: string;
  readonly sizes: string;
  readonly type: string;
  readonly purpose?: string;
}

export interface BrandManifest {
  readonly name: string;
  readonly short_name: string;
  readonly description: string;
  readonly start_url: string;
  readonly display: 'standalone' | 'minimal-ui' | 'browser';
  readonly background_color: string;
  readonly theme_color: string;
  readonly icons: readonly BrandManifestIcon[];
}

/** Site-wide web app manifest in Web App Manifest format. */
export const BRAND_MANIFEST: BrandManifest = Object.freeze({
  name: 'YSA STUDIO',
  short_name: 'YSA',
  description:
    'YSA STUDIO engineers fast, accessible, cinematic web experiences where design, motion and code operate as one system.',
  start_url: '/',
  display: 'standalone',
  background_color: BRAND_COLORS.obsidian,
  theme_color: BRAND_COLORS.obsidian,
  icons: Object.freeze([
    Object.freeze({
      src: '/icons/icon.svg',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any',
    }),
  ]),
});
