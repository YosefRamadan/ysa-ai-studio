# RFC-010: Platform Adapter Layer

> **Implementation note (2026-12-23):** Implemented in `@ysa/platform`: ports actually consumed by the runtime (`raf`, `dom`, `storage`, `mediaQuery`, `visibility`, `viewport`, `pointer`), browser adapters, headless adapters and a deterministic test harness. Not implemented as written below: the `PlatformBuilder`/global `Platform` singleton (replaced by constructor injection from one composition root, [ADR-0001](./adr/0001-explicit-dependency-injection.md)), and the Clipboard, Resize, History, URL and Performance adapters (clipboard logic currently lives in a small tested helper in the web app). See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md).

## Objective
Establish a single boundary layer abstracting all Host Environment APIs (Browser/Node/Electron) away from the Runtime Engines.

## Motivation
To guarantee that YSA STUDIO remains framework-agnostic, we must decouple all internal logic from the DOM, `window`, `navigator`, and other browser-specific concepts. This enables SSR safety, headless testing, and future native porting.

## Architecture
The Platform package consists of:
- **Interfaces**: Explicit contracts for `DOM`, `Storage`, `Clipboard`, `MediaQuery`, `Resize`, `Pointer`, `RAF`, `Visibility`, `History`, `URL`, and `Performance`.
- **Adapters**: Concrete implementations wrapping native browser APIs safely (e.g. `DOMAdapter`).
- **Core**: `PlatformBuilder` constructs a `PlatformRegistry`, exposed via a global `Platform` singleton.

## Subsystem Dependencies
- **Theme Runtime** depends on `IMediaQueryAdapter` & `IDOMAdapter`.
- **Motion Runtime** depends on `IRAFAdapter` & `IPerformanceAdapter`.
- **Scene Runtime** depends on `IResizeAdapter`.
- **Cursor Runtime** depends on `IPointerAdapter`.
- **State Runtime** depends on `IStorageAdapter`.
- **Router/Navigation** depends on `IHistoryAdapter` & `IURLAdapter`.

## Alternatives Considered
- **Direct dependency injection per engine**: Over-complicates constructor signatures. Grouping adapters under a `PlatformRegistry` simplifies the `Kernel` bootstrap phase.
