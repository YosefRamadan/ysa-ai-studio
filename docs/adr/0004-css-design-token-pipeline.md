# ADR-0004: TypeScript tokens → generated CSS custom properties

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

RFC-002 and RFC-013 define a large token vocabulary (colors, typography, spacing, radii, elevation, motion durations/easings, z-index, blur, opacity) and require that DOM styling and WebGL scenes stay in sync, that themes switch without a flash of the wrong theme, and that contrast meets WCAG AA. RFC-013 mentions Tailwind as the original styling approach. Hand-maintaining the same palette in TypeScript, CSS, Tailwind config and GLSL would inevitably drift.

## Decision

1. **TypeScript is the single source of truth.** `packages/theme-engine/src/tokens/` defines `SHARED_TOKENS`, `OBSIDIAN_THEME` (dark, default) and `SLATE_THEME` (light), typed by `ThemeTokens`. Both themes are frozen objects checked at compile time.
2. **Build-time generation.** `scripts/generate-tokens-css.ts` renders both themes through `renderThemeCss()` into `apps/web/src/styles/tokens.generated.css` (`:root` / `[data-theme='obsidian']` and `[data-theme='slate']` blocks of `--ysa-*` custom properties). The same script writes `apps/web/public/icons/icon.svg` from `BRAND_GEOMETRY` in `@ysa/design-engine` and `apps/web/public/site.webmanifest`. The script is idempotent (it reports `generated` or `unchanged`) and runs automatically before `dev`, `build` and `check`.
3. **Theme switching via one root attribute.** `ThemeEngine` resolves the preference (saved choice → system → Obsidian default), sets `data-theme` and `color-scheme` on `<html>`, persists to `localStorage` under `ysa.theme.preference` and syncs cross-tab via the `storage` event. `THEME_BOOT_SCRIPT` is inlined in `<head>` so the correct `data-theme` is applied before first paint (no flash). Switching adds a temporary transition class (800 ms) that is skipped under reduced motion; only the resolved colors change, no React tree re-renders.
4. **Components consume CSS variables only.** `@ysa/ui` and the app stylesheet use `var(--ysa-*)` and logical properties (`margin-inline-start`, `padding-block`, `inset-inline`, …) for LTR/RTL. Arabic typography overrides are scoped with `html[lang='ar']`. There is no Tailwind and no CSS-in-JS runtime.
5. **WebGL reads the same variables.** The hero scene's palette is read from computed CSS custom properties (`--ysa-color-scene-*`), so a theme change repaints the scene with the new palette. The fallback CSS artwork uses the same variables.
6. **Contrast is enforced by tests.** `tokens.test.ts` computes WCAG contrast ratios from the token objects and fails if text/background combinations drop below AA in either theme. Token schema tests also assert every token category renders to CSS variables.

## Consequences

- Positive: one place to change a color, spacing step or duration; both themes and all generated brand assets derive from typed sources; no utility-class drift; runtime theme switching is a single attribute change; RTL support is structural, not a separate stylesheet.
- Negative: generated files must not be edited by hand (`tokens.generated.css` is excluded from Prettier and ESLint); contributors must run `npm run tokens:css` (or `npm run check`) after token edits; arbitrary one-off values are discouraged, which occasionally means adding a token first.
- Notes: `tokens.generated.css` is imported once in `Layout.astro` together with the local `@fontsource` faces whose family names the token font stacks reference (`Space Grotesk Variable`, `JetBrains Mono Variable`, `Noto Naskh Arabic Variable`, `Instrument Serif`, `IBM Plex Sans Arabic`).

## Alternatives considered

- **Tailwind CSS (as mentioned in RFC-013).** Rejected: the RFC's own rule is "no raw Tailwind colors, tokens via `var(--token)`", which removes most of Tailwind's value; it would add a build dependency and a second configuration surface for breakpoints and fonts while the real-time theme switch and WebGL palette coupling still need CSS custom properties.
- **CSS-in-JS (styled-components, Emotion, vanilla-extract).** Rejected: runtime CSS-in-JS costs bundle size and render time; the site is mostly static HTML with a handful of islands, so plain CSS with custom properties is simpler and cacheable.
- **Hand-written CSS variables.** Rejected: two themes × dozens of tokens maintained by hand invites drift and makes contrast testing impossible.
- **Importing `.css` directly from TypeScript modules at runtime.** Rejected: browsers do not execute TypeScript; the build-time generation step keeps the source of truth usable by tests, the generator script and the WebGL palette reader.
