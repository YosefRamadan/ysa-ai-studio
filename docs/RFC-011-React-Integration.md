# RFC-011: React Integration Layer

> **Implementation note (2026-12-23):** Implemented in `@ysa/react-integration`: `bootAppRuntime()` composition root, `RuntimeProvider` (accepts a ready runtime or a lazy loader), hooks `useTheme`, `useMotion`, `useNavigation`, `useStore`, `useMagneticTarget`, `EngineBoundary`, `CursorLayer`, and app stores for UI/navigation. Delta: one runtime context with per-store subscriptions instead of separate providers per engine; no `useCursor`/`useScene` hooks (islands use `useRuntime()` directly). See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md).

## Objective
Create a dedicated boundary package (`@ysa/react-integration`) that serves as the sole integration point between React components and the framework-agnostic Runtime Engines.

## Motivation
Runtime Engines (Motion, Theme, Cursor, Scene, State) are built purely in TypeScript. If React components access them directly via globals or prop-drilling, the architecture becomes tightly coupled. By providing standard React patterns (Context, Hooks, Boundaries), we keep the UI declarative and the Runtimes pure.

## Architecture
The React Integration Layer consists of:
- **Providers**: Granular React Contexts for each engine (`ThemeProvider`, `MotionProvider`, etc.).
- **Hooks**: Idiomatic React hooks for consumption (`useMotion`, `useTheme`, `useStore`).
- **Boundaries**: Wrapper components (`EngineBoundary`) to inject engine instances seamlessly into the React render tree.
- **Bindings**: Adapter logic for specific React behaviors related to a particular engine.

## Subscription & State Management
- `useTheme` and `useStore` internally subscribe to the underlying Engine's state, triggering React re-renders only when the relevant state updates.
- `useMotion`, `useCursor`, and `useScene` provide the direct engine instances, as these are typically queried imperatively or updated in tight loops (e.g., RAF) where React state updates would be too slow.

## Alternatives Considered
- **Single Context**: Putting all engines in one `EngineContext`. Rejected because a change in one engine's state would cause the entire app tree to re-render. Granular contexts solve this.
