/**
 * YSA STUDIO brand assets (SSOT — see docs/BRAND_ASSETS.md).
 *
 * Pure TypeScript: no React, no DOM, no framework.
 */

export const BRAND_COLORS = Object.freeze({
  softWhite: '#F5F5F7',
  graphite: '#1A1A1D',
  obsidian: '#0C0C0E',
  electricViolet: '#7C5CFF',
} as const);

export type BrandColorName = keyof typeof BRAND_COLORS;

export type BrandPolygonId = 'pillar' | 'diagonal-top' | 'diagonal-middle' | 'diagonal-bottom';

export interface BrandPolygon {
  readonly id: BrandPolygonId;
  readonly points: string;
}

/** The symbol is built from exactly four polygons on a 100x100 grid. */
export const BRAND_GEOMETRY = Object.freeze({
  viewBox: '0 0 100 100',
  width: 100,
  height: 100,
  angleDegrees: 31,
  gapRatio: 0.6,
  polygons: Object.freeze([
    { id: 'pillar', points: '10,11 25,20 25,90 10,99' },
    { id: 'diagonal-top', points: '30,12 45,3 45,18 30,27' },
    { id: 'diagonal-middle', points: '30,42 65,21 65,36 30,57' },
    { id: 'diagonal-bottom', points: '30,72 85,39 85,54 30,87' },
  ] as const satisfies readonly BrandPolygon[]),
} as const);

export type LogoVariant =
  | 'icon'
  | 'logoPrimary'
  | 'logoSecondary'
  | 'logoHorizontal'
  | 'logoVertical'
  | 'wordmark'
  | 'logoMonochrome'
  | 'logoInverse';

export const LOGO_VARIANTS: readonly LogoVariant[] = Object.freeze([
  'icon',
  'logoPrimary',
  'logoSecondary',
  'logoHorizontal',
  'logoVertical',
  'wordmark',
  'logoMonochrome',
  'logoInverse',
]);

const FONT_SANS = "'Space Grotesk', 'Helvetica Neue', Arial, sans-serif";
const FONT_MONO = "'JetBrains Mono', ui-monospace, 'Courier New', monospace";

interface SymbolPalette {
  readonly base: string;
  readonly accent?: string;
  readonly accentPolygon?: BrandPolygonId;
}

function symbolMarkup(transform: string, palette: SymbolPalette, label?: string): string {
  const polygons = BRAND_GEOMETRY.polygons
    .map((polygon) => {
      const fill =
        palette.accent && palette.accentPolygon === polygon.id ? palette.accent : palette.base;
      return `<polygon points="${polygon.points}" fill="${fill}" />`;
    })
    .join('');
  return `<g${label ? ` aria-label="${label}"` : ''} transform="${transform}">${polygons}</g>`;
}

function svg(viewBox: string, label: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${label}" fill="none">${body}</svg>`;
}

function wordmarkYsa(x: number, y: number, size: number, fill: string, anchor?: 'middle'): string {
  const position = anchor ? ` text-anchor="${anchor}"` : '';
  return `<text x="${x}" y="${y}"${position} font-family="${FONT_SANS}" font-size="${size}" font-weight="700" letter-spacing="-0.02em" fill="${fill}">YSA</text>`;
}

function wordmarkStudio(
  x: number,
  y: number,
  size: number,
  fill: string,
  spacing: number,
  anchor?: 'middle',
): string {
  const position = anchor ? ` text-anchor="${anchor}"` : '';
  return `<text x="${x}" y="${y}"${position} font-family="${FONT_MONO}" font-size="${size}" font-weight="500" letter-spacing="${spacing}px" fill="${fill}">STUDIO</text>`;
}

const { softWhite, graphite, electricViolet } = BRAND_COLORS;

function horizontalLockup(
  label: string,
  symbolFill: string,
  wordmarkFill: string,
  studioFill: string,
): string {
  return svg(
    '0 0 352 100',
    label,
    `${symbolMarkup('translate(0 12) scale(0.76)', { base: symbolFill })}
${wordmarkYsa(102, 65, 48, wordmarkFill)}
${wordmarkStudio(228, 63, 18, studioFill, 6)}`,
  );
}

function verticalLockup(
  label: string,
  symbol: SymbolPalette,
  wordmarkFill: string,
  studioFill: string,
): string {
  return svg(
    '0 0 260 196',
    label,
    `${symbolMarkup('translate(80 6)', symbol)}
${wordmarkYsa(130, 146, 44, wordmarkFill, 'middle')}
${wordmarkStudio(133, 176, 17, studioFill, 8, 'middle')}`,
  );
}

function buildAssets(): Record<LogoVariant, string> {
  return {
    icon: svg(
      BRAND_GEOMETRY.viewBox,
      'YSA STUDIO symbol',
      symbolMarkup('translate(0 0)', {
        base: softWhite,
        accent: electricViolet,
        accentPolygon: 'diagonal-middle',
      }),
    ),
    logoPrimary: verticalLockup(
      'YSA STUDIO',
      { base: softWhite, accent: electricViolet, accentPolygon: 'diagonal-middle' },
      softWhite,
      softWhite,
    ),
    logoSecondary: horizontalLockup('YSA STUDIO', softWhite, softWhite, electricViolet),
    logoHorizontal: horizontalLockup('YSA STUDIO', softWhite, softWhite, softWhite),
    logoVertical: verticalLockup('YSA STUDIO', { base: softWhite }, softWhite, softWhite),
    wordmark: svg(
      '0 0 216 64',
      'YSA STUDIO',
      `${wordmarkYsa(0, 46, 44, softWhite)}
${wordmarkStudio(102, 44, 17, softWhite, 6.5)}`,
    ),
    logoMonochrome: verticalLockup(
      'YSA STUDIO',
      { base: 'currentColor' },
      'currentColor',
      'currentColor',
    ),
    logoInverse: horizontalLockup('YSA STUDIO', graphite, graphite, graphite),
  };
}

/** Pre-rendered vector markup for every official logo variant. */
export const BRAND_ASSETS: Readonly<Record<LogoVariant, string>> = Object.freeze(buildAssets());

/**
 * Renders the bare symbol with a custom fill (for canvas, favicons, loaders).
 * `accentFill` recolors the signature middle slice.
 */
export function renderSymbolSvg(options: { fill?: string; accentFill?: string } = {}): string {
  const fill = options.fill ?? softWhite;
  const accent = options.accentFill ?? fill;
  return svg(
    BRAND_GEOMETRY.viewBox,
    'YSA STUDIO symbol',
    symbolMarkup('translate(0 0)', {
      base: fill,
      accent,
      accentPolygon: 'diagonal-middle',
    }),
  );
}
