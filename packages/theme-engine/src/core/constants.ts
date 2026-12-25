export const THEME_STORAGE_KEY = 'ysa.theme.preference';
export const THEME_ATTRIBUTE = 'data-theme';
export const THEME_TRANSITION_CLASS = 'theme-transitioning';
export const DEFAULT_PREFERENCE = 'obsidian' as const;

export const THEME_MODES = ['obsidian', 'slate'] as const;
export const THEME_PREFERENCES = ['obsidian', 'slate', 'system'] as const;

export const A11Y_QUERIES = Object.freeze({
  darkScheme: '(prefers-color-scheme: dark)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
  highContrast: '(prefers-contrast: more)',
  reducedTransparency: '(prefers-reduced-transparency: reduce)',
} as const);

export const THEME_EVENTS = Object.freeze({
  changed: 'theme.changed',
  a11yChanged: 'a11y.preference.changed',
} as const);
