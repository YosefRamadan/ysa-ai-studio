import type { SharedTokens } from './schema';

/**
 * Shared tokens. Fibonacci spacing, editorial typography and the
 * "Animation Timing Bible" durations (docs/YSA STUDIO 2.md, chapter 11).
 *
 * Font stacks are intentionally per-glyph: Latin text resolves to the Latin
 * face and Arabic text falls through to the Arabic face automatically.
 */
export const SHARED_TOKENS: SharedTokens = Object.freeze({
  typography: Object.freeze({
    // Family names match the @fontsource / @fontsource-variable declarations
    // imported by apps/web/src/layouts/Layout.astro.
    fontDisplay:
      "'Instrument Serif', 'Noto Naskh Arabic Variable', Georgia, 'Times New Roman', serif",
    fontSans:
      "'Space Grotesk Variable', 'IBM Plex Sans Arabic', system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontMono:
      "'JetBrains Mono Variable', 'IBM Plex Sans Arabic', ui-monospace, 'Cascadia Mono', Consolas, monospace",
    sizeDisplay: 'clamp(2.9rem, 9vw, 8.75rem)',
    sizeH1: 'clamp(2.25rem, 5.6vw, 5rem)',
    sizeH2: 'clamp(1.8rem, 3.6vw, 3.25rem)',
    sizeH3: 'clamp(1.3rem, 1.9vw, 1.75rem)',
    sizeLead: 'clamp(1.125rem, 1.5vw, 1.45rem)',
    sizeBody: '1.0625rem',
    sizeSmall: '0.9375rem',
    sizeMeta: '0.75rem',
    leadingDisplay: '1.02',
    leadingHeading: '1.12',
    leadingBody: '1.65',
    leadingRelaxed: '1.8',
    trackingEyebrow: '0.18em',
    trackingTight: '-0.02em',
  }),
  space: Object.freeze({
    '1': '4px',
    '2': '8px',
    '3': '13px',
    '4': '21px',
    '5': '34px',
    '6': '55px',
    '7': '89px',
    '8': '144px',
    '9': '233px',
  }),
  radius: Object.freeze({
    none: '0px',
    xs: '2px',
    sm: '6px',
    md: '13px',
    lg: '21px',
    pill: '999px',
  }),
  motion: Object.freeze({
    duration: Object.freeze({
      instant: '0ms',
      micro: '150ms',
      button: '200ms',
      card: '300ms',
      reveal: '600ms',
      theme: '800ms',
      scene: '1100ms',
      camera: '1600ms',
    }),
    ease: Object.freeze({
      out: 'cubic-bezier(0.16, 1, 0.3, 1)',
      inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
      standard: 'cubic-bezier(0.2, 0, 0, 1)',
      in: 'cubic-bezier(0.7, 0, 0.84, 0)',
      linear: 'linear',
    }),
  }),
  blur: Object.freeze({
    glass: '20px',
    deep: '40px',
  }),
  z: Object.freeze({
    base: '0',
    raised: '10',
    nav: '40',
    overlay: '70',
    boot: '90',
    // Above the boot ident and overlays: hiding the native cursor must never
    // leave the visitor without a pointer while a layer is on top.
    cursor: '95',
    skip: '100',
  }),
  breakpoints: Object.freeze({
    sm: '640px',
    md: '900px',
    lg: '1200px',
    xl: '1440px',
  }),
});
