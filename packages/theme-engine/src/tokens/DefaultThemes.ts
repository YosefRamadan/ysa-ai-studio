import { SHARED_TOKENS } from './shared';
import type { ThemeMode, ThemeTokens } from './schema';

/**
 * YSA Obsidian Cinema — the signature dark theme.
 * Every text/background pair is validated against WCAG AA in the test suite.
 */
export const OBSIDIAN_THEME: ThemeTokens = Object.freeze({
  ...SHARED_TOKENS,
  id: 'obsidian',
  name: 'YSA Obsidian Cinema',
  description: 'Cinematic darkness with soft-white typography and electric violet light.',
  mode: 'dark',
  colors: Object.freeze({
    bg: '#0C0C0E',
    bgDeep: '#08080A',
    bgElevated: '#111115',
    surface: '#131318',
    surfaceStrong: '#1A1A20',
    text: '#F5F5F7',
    textMuted: '#ABABB8',
    textSubtle: '#8E8E9A',
    border: 'rgba(245, 245, 247, 0.09)',
    borderStrong: 'rgba(245, 245, 247, 0.2)',
    hairline: 'rgba(245, 245, 247, 0.06)',
    accent: '#7C5CFF',
    accentText: '#A891FF',
    accentFill: '#6847EE',
    onAccent: '#F5F5F7',
    accentSoft: 'rgba(124, 92, 255, 0.16)',
    focusRing: '#B3A1FF',
    selection: 'rgba(124, 92, 255, 0.42)',
    glow: 'rgba(124, 92, 255, 0.38)',
    glassBg: 'rgba(12, 12, 14, 0.72)',
    scrim: 'rgba(8, 8, 10, 0.72)',
    success: '#79D7AE',
    warning: '#E8B86B',
    danger: '#F08A7A',
    sceneBase: '#0A0A12',
    sceneHorizon: '#181233',
    sceneGrid: '#7C5CFF',
    sceneLight: '#B7A6FF',
    sceneDust: '#E9E4FF',
  }),
  elevation: Object.freeze({
    shadowSurface: 'inset 0 1px 0 rgba(245, 245, 247, 0.05), 0 30px 80px -40px rgba(0, 0, 0, 0.9)',
    shadowRaised: 'inset 0 1px 0 rgba(245, 245, 247, 0.08), 0 45px 110px -45px rgba(0, 0, 0, 0.95)',
    glowAccent:
      '0 0 0 1px rgba(124, 92, 255, 0.35), 0 0 28px -4px rgba(124, 92, 255, 0.55), 0 0 100px -20px rgba(124, 92, 255, 0.45)',
    glowAccentStrong:
      '0 0 0 1px rgba(124, 92, 255, 0.5), 0 0 16px -2px rgba(124, 92, 255, 0.7), 0 0 72px -8px rgba(124, 92, 255, 0.6), 0 0 160px -24px rgba(124, 92, 255, 0.5)',
  }),
});

/**
 * YSA Slate Light — the editorial daylight theme.
 * Never pure white: surfaces are cool slate greys.
 */
export const SLATE_THEME: ThemeTokens = Object.freeze({
  ...SHARED_TOKENS,
  id: 'slate',
  name: 'YSA Slate Light',
  description: 'Editorial daylight: soft slate paper, graphite ink and deep violet.',
  mode: 'light',
  colors: Object.freeze({
    bg: '#E8E8ED',
    bgDeep: '#E0E0E7',
    bgElevated: '#EFEFF3',
    surface: '#F3F3F6',
    surfaceStrong: '#DCDCE4',
    text: '#131316',
    textMuted: '#4C4C58',
    textSubtle: '#5C5C68',
    border: 'rgba(19, 19, 22, 0.14)',
    borderStrong: 'rgba(19, 19, 22, 0.28)',
    hairline: 'rgba(19, 19, 22, 0.08)',
    accent: '#5B3FE0',
    accentText: '#5232D6',
    accentFill: '#5B3FE0',
    onAccent: '#F5F5F7',
    accentSoft: 'rgba(91, 63, 224, 0.1)',
    focusRing: '#4A2CCB',
    selection: 'rgba(91, 63, 224, 0.24)',
    glow: 'rgba(91, 63, 224, 0.22)',
    glassBg: 'rgba(236, 236, 241, 0.78)',
    scrim: 'rgba(224, 224, 231, 0.78)',
    success: '#1F6B4A',
    warning: '#8A5A12',
    danger: '#A83526',
    sceneBase: '#E6E5F0',
    sceneHorizon: '#CFC8F2',
    sceneGrid: '#5B3FE0',
    // Daylight palette: the "sun" is a warm-white core with a violet halo, so
    // the shader reads as a bright light on pale paper rather than a dark orb.
    sceneLight: '#8A6CFF',
    sceneDust: '#FBF8FF',
  }),
  elevation: Object.freeze({
    shadowSurface:
      'inset 0 1px 0 rgba(245, 245, 247, 0.7), 0 24px 60px -36px rgba(20, 20, 40, 0.28)',
    shadowRaised:
      'inset 0 1px 0 rgba(245, 245, 247, 0.85), 0 36px 90px -40px rgba(20, 20, 40, 0.34)',
    glowAccent:
      '0 0 0 1px rgba(91, 63, 224, 0.28), 0 0 28px -6px rgba(91, 63, 224, 0.28), 0 0 90px -24px rgba(91, 63, 224, 0.22)',
    glowAccentStrong:
      '0 0 0 1px rgba(91, 63, 224, 0.38), 0 0 16px -4px rgba(91, 63, 224, 0.4), 0 0 70px -14px rgba(91, 63, 224, 0.36), 0 0 140px -28px rgba(91, 63, 224, 0.28)',
  }),
});

export const DEFAULT_THEMES: Readonly<Record<ThemeMode, ThemeTokens>> = Object.freeze({
  obsidian: OBSIDIAN_THEME,
  slate: SLATE_THEME,
});

export const THEME_MODES: readonly ThemeMode[] = Object.freeze(['obsidian', 'slate']);
