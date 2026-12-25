# Design Tokens

> **Not authored yet.** This file was an empty placeholder in the original repository; no standalone token reference has been written for it.

The token system is implemented and documented elsewhere:

- Source of truth: `packages/theme-engine/src/tokens/` (`schema.ts`, `shared.ts`, `DefaultThemes.ts`, `css.ts`).
- Generated CSS variables: `apps/web/src/styles/tokens.generated.css` (run `npm run tokens:css` after edits; do not edit by hand).
- Rationale and pipeline: [`adr/0004-css-design-token-pipeline.md`](./adr/0004-css-design-token-pipeline.md).
- Theme design intent: [`DESIGN_LANGUAGE_BIBLE.md`](./DESIGN_LANGUAGE_BIBLE.md) and [`RFC-002-Theme-Engine.md`](./RFC-002-Theme-Engine.md) (with its implementation note).

## Elevation & glow tokens (current)

Both themes (Obsidian dark, Slate light) expose the same elevation variables; components reference them, never raw shadows:

| Token | Role |
| --- | --- |
| `--ysa-shadow-surface` | Quiet resting surface. |
| `--ysa-shadow-raised` | Panels and the case-study frame. |
| `--ysa-glow-accent` | Resting primary CTA — tight ring + a single soft dispersion. |
| `--ysa-glow-accent-strong` | Hovered/pressed focal moments only: tight ring + 16 px core + 72 px halo + 160 px dispersion (layered glow). Added in the visual upgrade for primary-button hover; Slate uses a denser purple mix so the glow stays visible on a light page. |

Adding a token is a TypeScript edit in `packages/theme-engine/src/tokens/` followed by `npm run tokens:css`; `tokens.test.ts` fails if the generated CSS drifts from `renderThemeCss()`.
