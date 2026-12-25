/**
 * Scene palette bridge: the WebGL hero reads its five colors from the CSS
 * custom properties generated from the active theme's token set. The shader
 * never hardcodes a color, so switching themes (or adding a theme) updates the
 * scene automatically.
 */
export interface ScenePalette {
  readonly base: string;
  readonly horizon: string;
  readonly grid: string;
  readonly light: string;
  readonly dust: string;
}

export const SCENE_PALETTE_VARS = Object.freeze({
  base: '--ysa-color-scene-base',
  horizon: '--ysa-color-scene-horizon',
  grid: '--ysa-color-scene-grid',
  light: '--ysa-color-scene-light',
  dust: '--ysa-color-scene-dust',
} as const);

/** Obsidian palette — used only if computed styles are unavailable or unparsable. */
export const FALLBACK_SCENE_PALETTE: ScenePalette = Object.freeze({
  base: '#0A0A12',
  horizon: '#181233',
  grid: '#7C5CFF',
  light: '#B7A6FF',
  dust: '#E9E4FF',
});

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Reads the scene palette from a computed style declaration (injectable for tests). */
export function readPaletteFromStyle(
  style: Pick<CSSStyleDeclaration, 'getPropertyValue'>,
): ScenePalette {
  const read = (name: string, fallback: string): string => {
    const value = style.getPropertyValue(name).trim();
    return HEX.test(value) ? value : fallback;
  };
  return {
    base: read(SCENE_PALETTE_VARS.base, FALLBACK_SCENE_PALETTE.base),
    horizon: read(SCENE_PALETTE_VARS.horizon, FALLBACK_SCENE_PALETTE.horizon),
    grid: read(SCENE_PALETTE_VARS.grid, FALLBACK_SCENE_PALETTE.grid),
    light: read(SCENE_PALETTE_VARS.light, FALLBACK_SCENE_PALETTE.light),
    dust: read(SCENE_PALETTE_VARS.dust, FALLBACK_SCENE_PALETTE.dust),
  };
}

/** Reads the palette from the current theme applied to the document root. */
export function readScenePalette(): ScenePalette {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return FALLBACK_SCENE_PALETTE;
  }
  try {
    return readPaletteFromStyle(window.getComputedStyle(document.documentElement));
  } catch {
    return FALLBACK_SCENE_PALETTE;
  }
}
