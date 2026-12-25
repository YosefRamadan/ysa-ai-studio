/**
 * Design token schema (RFC-002).
 *
 * Themes are plain data. The Theme Engine applies them as CSS custom properties
 * on the root element; WebGL and other non-CSS consumers read `getTokens()`.
 */

export type ThemeMode = 'obsidian' | 'slate';
export type ThemePreference = ThemeMode | 'system';

export interface ThemeColors {
  readonly bg: string;
  readonly bgDeep: string;
  readonly bgElevated: string;
  readonly surface: string;
  readonly surfaceStrong: string;
  readonly text: string;
  readonly textMuted: string;
  readonly textSubtle: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly hairline: string;
  readonly accent: string;
  readonly accentText: string;
  readonly accentFill: string;
  readonly onAccent: string;
  readonly accentSoft: string;
  readonly focusRing: string;
  readonly selection: string;
  readonly glow: string;
  readonly glassBg: string;
  readonly scrim: string;
  readonly success: string;
  readonly warning: string;
  readonly danger: string;
  /** Scene palette consumed by WebGL / canvas scenes. */
  readonly sceneBase: string;
  readonly sceneHorizon: string;
  readonly sceneGrid: string;
  readonly sceneLight: string;
  readonly sceneDust: string;
}

export interface ThemeElevation {
  readonly shadowSurface: string;
  readonly shadowRaised: string;
  readonly glowAccent: string;
  /** Hover/focus state of the primary glow: tighter core, wider dispersion. */
  readonly glowAccentStrong: string;
}

export interface ThemeTypography {
  readonly fontDisplay: string;
  readonly fontSans: string;
  readonly fontMono: string;
  readonly sizeDisplay: string;
  readonly sizeH1: string;
  readonly sizeH2: string;
  readonly sizeH3: string;
  readonly sizeLead: string;
  readonly sizeBody: string;
  readonly sizeSmall: string;
  readonly sizeMeta: string;
  readonly leadingDisplay: string;
  readonly leadingHeading: string;
  readonly leadingBody: string;
  readonly leadingRelaxed: string;
  readonly trackingEyebrow: string;
  readonly trackingTight: string;
}

export interface ThemeMotion {
  readonly duration: {
    readonly instant: string;
    readonly micro: string;
    readonly button: string;
    readonly card: string;
    readonly reveal: string;
    readonly theme: string;
    readonly scene: string;
    readonly camera: string;
  };
  readonly ease: {
    readonly out: string;
    readonly inOut: string;
    readonly standard: string;
    readonly in: string;
    readonly linear: string;
  };
}

export interface ThemeBreakpoints {
  readonly sm: string;
  readonly md: string;
  readonly lg: string;
  readonly xl: string;
}

/** Tokens shared by every theme (layout, type, motion). */
export interface SharedTokens {
  readonly typography: ThemeTypography;
  readonly space: Readonly<Record<'1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9', string>>;
  readonly radius: Readonly<Record<'none' | 'xs' | 'sm' | 'md' | 'lg' | 'pill', string>>;
  readonly motion: ThemeMotion;
  readonly blur: Readonly<Record<'glass' | 'deep', string>>;
  readonly z: Readonly<
    Record<'base' | 'raised' | 'nav' | 'cursor' | 'overlay' | 'boot' | 'skip', string>
  >;
  readonly breakpoints: ThemeBreakpoints;
}

export interface ThemeTokens extends SharedTokens {
  readonly id: ThemeMode;
  readonly name: string;
  readonly description: string;
  readonly mode: 'dark' | 'light';
  readonly colors: ThemeColors;
  readonly elevation: ThemeElevation;
}

/** WCAG 2.2 AA thresholds used by theme validation. */
export const CONTRAST_THRESHOLDS = Object.freeze({
  bodyText: 4.5,
  largeText: 3,
  uiComponent: 3,
} as const);
