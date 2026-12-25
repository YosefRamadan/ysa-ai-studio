# RFC-012: Application Shell Architecture

> **Implementation note (2026-12-23):** The shell is a **static Astro page** (`Layout.astro` + `HomePage.astro`) with a real boot overlay driven by the actual kernel boot (`apps/web/src/experience/bootstrap.ts`), and only four hydrated React islands share one lazily booted runtime. The React `AppShell` / `BootManager` / `useStartup` / `LoadingBoundary` tree described below was intentionally not built; with JavaScript disabled the full page is visible and the overlay never appears. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) and [ADR-0002](./adr/0002-static-shell-react-islands-lazy-runtime.md).

## Objective
Design and implement the core `AppShell` handling the application bootstrapping process, initialization diagnostics, and structural boundary orchestration prior to mounting any business logic or interactive layout islands.

## Motivation
With the underlying Runtime Engines (`Theme`, `Motion`, `Scene`, etc.) and the `React Integration` layer complete, we need a root boundary that safely orchestrates the topological boot sequence. If an engine crashes during startup, the application should display diagnostics rather than fail silently. A faked CSS loading screen is unacceptable; the `BootScreen` must genuinely represent the Kernel's instantiation phase.

## Architecture
The Application Shell consists of:
1. **Error Boundaries (`ErrorBoundary`)**: Catches React crashes within the tree and displays fallback UI.
2. **Suspense Boundaries (`LoadingBoundary`)**: Handles dynamic module imports efficiently.
3. **Boot Manager (`BootManager`)**:
   - Executes the boot sequence using the `useStartup` orchestrator hook.
   - Modifies boot UI state using the `useBoot` status machine.
   - Mounts the `BootScreen` while `status !== READY`.
4. **App Providers (`AppProviders`)**: Once boot completes, cleanly wraps the `AppLayout` with the initialized `Kernel`.

## Sequence Flow
1. **IDLE**: The application loads.
2. **BOOTING**: `PlatformBuilder` constructs the environment interfaces. `Kernel` initiates engine creation chronologically.
3. The `BootScreen` visually progresses tracking true milestones.
4. **READY**: Hand-off to `AppLayout`.

## Alternatives Considered
- **Astro-native bootloader**: Keeping the bootloader entirely in Astro and vanilla JS. Rejected because React needs access to the initialized Kernel reference and building it declaratively in React allows us to use the `react-integration` layer cleanly immediately upon completion.
