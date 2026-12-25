# ADR-0001: Explicit dependency injection through a single composition root

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

The RFCs describe a set of framework-agnostic engines (state, theme, motion, interaction, cursor, scene) that must cooperate without importing each other's concrete instances. RFC-010 originally suggested a `PlatformBuilder` exposing a global `Platform` singleton. Global singletons make tests order-dependent, leak state between documents, and make it impossible to run two isolated runtimes (for example, in tests or future embedded widgets).

## Decision

1. **Ports, not globals.** Engines receive what they need through constructor options. Host APIs arrive as small interfaces (`raf`, `dom`, `storage`, `mediaQuery`, `visibility`, `viewport`, `pointer`); cross-engine communication arrives as narrow ports (`events`, `state`, a `MotionEngine` instance for the Scene Engine, etc.).
2. **One composition root.** `bootAppRuntime()` in `@ysa/react-integration` is the only place that constructs engines, registers them with the `Kernel`, and wires the dependency graph:

   ```
   state -> theme
   state -> motion -> cursor        (interaction also feeds cursor)
   state -> interaction -> cursor
   state + motion + interaction -> scene
   ```

   The `Kernel` performs a topological sort, runs optional `initialize()` hooks, then `start()`, and exposes instances to `setup(context)` factories. `EventBus` is kernel infrastructure created by the composition root and passed to engines through the kernel context, so it is not registered as an engine.
3. **No mutable module state in engines.** Module scope only holds constants, types and pure helpers. The single intentional module-level singleton is `runtimePromise` in `apps/web/src/experience/bootstrap.ts`, which memoises the per-document boot so every Astro island shares one runtime; it is a browser-app concern, not an engine locator.
4. **Test doubles are first-class.** `@ysa/platform` ships `createHeadlessPlatform()` and `createTestPlatform()` (manual clock, fake DOM attributes, controllable media queries), so engine tests run deterministically in Node/happy-dom with no browser.

## Consequences

- Positive: tests can build isolated runtimes; no hidden cross-imports; engine packages stay portable; failures are isolated per engine (non-critical engines such as cursor and scene can fail while the page keeps working).
- Negative: wiring is explicit and verbose; adding an engine means touching the composition root and its tests; circular dependencies between engines must be resolved with ports or events rather than direct imports.
- Follow-up: if a second application or a widget needs a different engine set, `bootAppRuntime()` can take an engine selection or be complemented by a lower-level builder without changing engine packages.

## Alternatives considered

- **Service-locator / global registry (as sketched in RFC-010 and RFC-001).** Rejected: hidden dependencies, hard-to-isolate tests, and global state shared across documents.
- **Per-engine singletons exported from each package.** Rejected for the same reasons; also blocks server rendering where multiple requests may coexist.
- **A full DI container (Inversify et al.).** Rejected: decorators and runtime metadata are heavy for a small, fixed graph; explicit constructor calls are simpler to read and type-check.
