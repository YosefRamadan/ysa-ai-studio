# ADR-0003: Raw WebGL2 for the hero scene instead of three.js

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

RFC-003 and RFC-014 mention Three.js as one possible renderer for scenes. The first and currently only scene is the "Signal Horizon" hero: a full-viewport procedural backdrop with a horizon wash, a glowing light source, a perspective grid floor with anti-aliased lines, drifting fog, floating dust motes, a pulse ring, film grain and a vignette, driven by time, pointer and the active theme's palette. There are no models, textures, lights or scene graphs. The project rules also demand strict performance budgets and no unnecessary dependencies.

## Decision

1. **No three.js dependency.** The hero is a single fullscreen triangle generated from `gl_VertexID` and one GLSL ES 3.00 fragment shader (`apps/web/src/experience/hero/shaders.ts`). There are no vertex buffers, textures or per-frame allocations.
2. **Reusable WebGL helpers live in `@ysa/scene-engine`.** `hexToRgb01`, `computeBackingSize` (DPR capped at 2, minimum 1), `FULLSCREEN_VERTEX_SHADER`, `FullscreenPass` (uniform setters, draw, dispose) and `WebGLSetupError` are framework-agnostic and unit-tested. The `HeroScene` extends `BaseScene`, so its lifecycle is governed by the Scene Engine's strict state machine.
3. **The palette is never hard-coded in the shader.** `readScenePalette()` reads the computed values of `--ysa-color-scene-{base,horizon,grid,light,dust}` from the document root, so switching between Obsidian and Slate re-tints the scene through the same tokens as the CSS. The shader uses `mix()` rather than additive lighting so the same code reads correctly on dark and light palettes. The Slate palette intentionally provides a near-white `scene-dust` core with a violet `scene-light` halo so the light source stays a light source in daylight.
4. **One frame loop for the whole platform.** The Scene Engine drives the active scene from the Motion Engine's loop; it does not call `requestAnimationFrame` itself. The loop runs only while at least one scene is active and never runs when reduced motion is requested. The hero pauses via `IntersectionObserver` when it scrolls out of view.
5. **Graceful failure and accessibility.**
   - No WebGL2, shader failure, registration failure or missing scene engine hides the canvas and leaves the static CSS artwork (`.hero__fallback`) visible.
   - `webglcontextlost` is handled and `webglcontextrestored` re-initialises resources.
   - Disposal calls `WEBGL_lose_context`.
   - With `prefers-reduced-motion: reduce`, the scene renders a single static frame at a fixed time and repaints only on resize, theme change or context restore.
   - Light source and grid origin mirror with `html[dir="rtl"]` via the `uDir` uniform.
6. **Bilingual-aware pointer parallax.** Pointer position moves the light subtlely; touch input is ignored.

## Consequences

- Positive: the WebGL bundle is a few kilobytes of app code instead of a 3D engine; no peer dependency to update; full control over every draw call; the shader is the single source of visual behaviour and is trivial to re-tint from tokens.
- Negative: the project owns its GLSL and matrix-free math; adding 3D models, imported meshes, complex cameras or post-processing later would require writing a renderer. If a real 3D scene is needed, three.js can be introduced behind the `IScene`/`BaseScene` boundary without changing the Scene Engine or the rest of the app.
- Test strategy: `FullscreenPass` and the math helpers are unit-tested; `HeroScene` itself is covered by the headless-browser smoke pass (WebGL2 present, reduced-motion static frame, context loss handlers) rather than a mock GL context.

## Alternatives considered

- **three.js (or react-three-fiber).** Rejected for this scene: the full library is far larger than the effect requires, adds a dependency and a second render loop to reconcile with the Motion Engine, and the scene needs only a fragment shader. The RFC mentions it as an option, not a requirement.
- **Canvas 2D.** Rejected: a full-screen fragment shader is the natural fit for smooth gradients, perspective grid derivatives and grain at 60 fps; Canvas 2D would do the work on the CPU.
- **Pre-rendered video or static image.** Rejected: larger payloads, no theme reactivity, no pointer parallax, and less crisp on high-DPI screens than a shader rendered at device resolution. The static CSS fallback already covers the no-WebGL and reduced-motion static case.
- **CSS-only animated gradient.** Rejected as the primary hero: it cannot express the perspective floor, depth fog and light reflection described in the design language, and the CSS version exists as the fallback.
