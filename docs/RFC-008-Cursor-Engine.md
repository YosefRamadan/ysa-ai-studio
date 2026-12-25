# RFC-008: Cursor Engine Architecture

> **Implementation note (2026-12-23):** Implemented in `@ysa/cursor-engine`: spring-follow ring + dot, magnetic target field (radius, strength, priority, hover scale), pressed state, automatic disablement on coarse pointers, touch and reduced motion, diagnostics; rendered through `CursorLayer` in `@ysa/react-integration` and driven by the Motion Engine. Not implemented: drag/loading/trail states and blend-mode variants. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md).

## 1. Overview
The Cursor Engine is a framework-agnostic system managing cursor behavior across YSA STUDIO. It abstracts away cursor physics, magnetism, trails, state machines, and visual updates from the UI presentation layer, ensuring high-fidelity rendering without causing layout thrashing in React.

## 2. Motivation
Custom cursors implemented directly in React components often lead to severe performance bottlenecks due to continuous re-renders on `mousemove` events. By decoupling the cursor logic into a dedicated pure-TypeScript engine, we achieve frame-independent physics simulations (e.g. spring mass damping), offloaded to high-performance loops that push updates directly to DOM node styles.

## 3. Architecture Structure
- **CursorPhysics**: A spring-based physics model calculating velocity, acceleration, and damping for smooth motion interpolation.
- **MagneticField**: A system that registers `IMagneticTarget` zones. When the cursor enters the `radius`, it computes an artificial gravitational pull toward the target center, respecting `priority` and distance-based falloff.
- **DiagnosticsService**: A zero-allocation analytics tracker reporting Cursor FPS, physics latency, memory footprint, and engine health in real-time.
- **CursorEngine**: The facade managing the integration between inputs (via `InteractionEngine`), animation ticks (via `MotionEngine`), and the underlying physics models.
- **Adapters**: Concrete `ICursorAdapter` implementations apply calculated values (x, y, scale, rotation, blendMode) to the actual rendering layers (DOM `translate3d`, WebGL).

## 4. State Machine
The cursor transitions through a strictly typed state machine:
`Idle` -> `Moving` -> `Hover` -> `Pressed` -> `Dragging` -> `Loading` -> `Hidden` -> `Disposed`

State changes can be triggered explicitly by the EventBus (e.g., `interaction.pointerDown`) or implicitly by proximity to a magnetic target.

## 5. Magnetism
Targets define `x, y, width, height, radius, strength, priority`.
When the cursor breaches the `radius`, the engine computes a linear falloff based on distance, modifying the actual cursor coordinates towards the target center smoothly. The engine automatically enters the `Hover` state.

## 6. Performance Constraints
The `tick()` method avoids all object allocations to ensure GC pauses do not interfere with 120Hz monitor support. Spring physics use `deltaTime` to ensure frame-independence. Reduced motion accessibility instantly zeroes velocity and snaps the cursor to target coordinates.
