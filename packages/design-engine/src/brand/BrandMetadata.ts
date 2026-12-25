import { BRAND_COLORS, BRAND_GEOMETRY } from './BrandAssets';

export interface BrandMetadata {
  readonly name: string;
  readonly version: string;
  readonly tagline: string;
  readonly colors: typeof BRAND_COLORS;
  readonly geometry: typeof BRAND_GEOMETRY;
  readonly guidelines: {
    readonly dos: readonly string[];
    readonly donts: readonly string[];
  };
}

/** High-level design specifications, version control and core guidelines. */
export const BRAND_METADATA: BrandMetadata = Object.freeze({
  name: 'YSA STUDIO',
  version: '1.0.0',
  tagline: 'Digital presence, engineered.',
  colors: BRAND_COLORS,
  geometry: BRAND_GEOMETRY,
  guidelines: Object.freeze({
    dos: Object.freeze([
      'Use the four-polygon symbol from the official geometry only.',
      'Keep the symbol on the 100x100 grid and preserve its ~31 degree angle.',
      'Reserve Electric Violet for the signature slice, active states and focus.',
      'Choose the logo variant through BrandRegistry using theme and contrast state.',
    ]),
    donts: Object.freeze([
      'Never use pure black (#000000) or pure white (#FFFFFF).',
      'Never distort, rotate or redraw the symbol.',
      'Never fill entire surfaces with Electric Violet.',
      'Never add glows or drop-shadows to the logo.',
    ]),
  }),
});
