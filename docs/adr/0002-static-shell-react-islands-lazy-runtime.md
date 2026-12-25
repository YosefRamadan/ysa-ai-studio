# ADR-0002: Static Astro shell, selective React islands, one lazy runtime

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

RFC-012 proposed a client-rendered React `AppShell` that boots the kernel behind a loading screen before mounting the application. That model delays all content until JavaScript has loaded and executed, which conflicts with the project rules (SEO, performance, accessibility, resilient static content). The site is a bilingual portfolio whose content is known at build time; only navigation, the hero WebGL scene, cursor/magnetic feedback, reveal animations and the copy-email button need runtime behaviour.

## Decision

1. **Static Astro pages as the shell.** `/` (English, LTR) and `/ar/` (Arabic, RTL) are pre-rendered from `@ysa/content` and static `@ysa/ui` React components into complete HTML. Content, navigation, contact details and footer are readable and operable without JavaScript.
2. **Selective hydration.** Only four islands ship JavaScript:
   - `NavIsland` (`client:load`) – theme toggle, scroll tracker, reading progress, scroll-spy, mobile drawer with focus trap.
   - `HeroSceneCanvas` (`client:load`) – mounts the WebGL2 hero `HeroScene` in the Scene Engine.
   - `ContactActions` (`client:load`) – copy-email button with live status feedback.
   - `ExperienceLayer` (`client:load`) – reveal controller, static magnetic binder, `CursorLayer`.

   Importing a scene implementation inside `HeroSceneCanvas` also keeps the WebGL code out of the main island bundle until it is needed.
3. **One shared, lazily started runtime.** Each island wraps its content in `RuntimeProvider` with `loader={ensureRuntime}`. `ensureRuntime()` memoises a single `boot()` call per document, so the kernel boots once and all islands receive the same runtime when it resolves. Islands render their full SSR markup immediately and re-render once the runtime arrives. Hooks return safe defaults (`null` runtime, default theme snapshot, no-op navigation actions) during SSR and before hydration.
4. **Real boot overlay, progressive enhancement.** The inline head script sets `data-boot="pending"` only on the first visit of a browser session (`sessionStorage['ysa:booted']`). CSS shows the overlay only for `html[data-boot="pending"|"leaving"|"error"]`; with JavaScript disabled the attribute is never set and the overlay stays `display: none`. The overlay reports real kernel engine progress (`kernel.engine.ready` / `kernel.engine.failed` events), enforces a 1.4 s minimum so the CSS-only studio ident (brand mark construction, wordmark, caption) can finish, fades for 600 ms, then removes itself. A 5 s safety timer and the error state both fall back to the fully rendered page; reduced-motion visitors skip the overlay in the inline head script.
5. **No-JS fallbacks where behaviour is CSS-driven.**
   - Reveals only hide elements once JavaScript adds `.ysa-reveal--armed`; every `[data-reveal]` element is visible by default.
   - The theme toggle is hidden until the runtime sets `html[data-ysa="ready"]`.
   - On small viewports the inline navigation links are the default; they are swapped for the hydrated menu button only under `html[data-ysa="ready"]`.
   - The custom cursor only appears while `html[data-cursor="custom"]` is set by the Cursor Engine.
6. **Static parts never bind hooks.** Buttons and links in `.astro` files use `Button`/`ButtonLink` with `magnetic={false}` and declare `data-magnetic*` attributes that the static binder registers with the Cursor Engine. Hydrated components use `useMagneticTarget` and must not set `data-magnetic`, avoiding double registration. Interaction code for scroll reveals, boot events and clipboard lives in plain TypeScript modules with their own unit tests.

## Consequences

- Positive: fast first contentful paint, indexable bilingual HTML, works without JavaScript, the runtime stays a real platform layer behind the islands, and only one kernel boot happens per page.
- Negative: two rendering paths (Astro templates and React islands) must stay consistent; the runtime is `null` during SSR, so anything requiring engine state needs an island; static HTML and hydrated UI share class names and data contracts that must be kept in sync; the page is not a single-page app (navigation between languages is a normal document load).
- Mitigations: shared content package for both locales, shared UI primitives, contract tests for static bindings and clipboard, and a headless-browser smoke pass for boot, themes, drawer, RTL and reduced motion.

## Alternatives considered

- **Client-rendered React `AppShell` (RFC-012 as originally written).** Rejected: hides server HTML behind JS, hurts LCP/SEO, and requires a fake-feeling loading gate for a content site.
- **Hydrate the whole page as one React root.** Rejected: ships more JavaScript, re-renders static content, and couples content updates to runtime state. Astro's static HTML plus islands keeps the inert majority inert.
- **No framework runtime on the client (vanilla only).** Rejected: duplicates engine orchestration and loses the typed React integration layer (hooks, provider, error boundary) that RFC-011 requires.
- **Next.js/SSR framework.** Rejected: the site is fully static; Astro's zero-JS-by-default output is a better fit and avoids a server runtime.
