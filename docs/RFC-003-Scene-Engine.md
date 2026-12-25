# RFC-003: Scene Engine Architecture (Revised v0.6.2)

> **Implementation note (2026-12-23):** Implemented: `BaseScene` strict lifecycle, `SceneEngine` (registration, activation/pause/resume, failure isolation, a single loop borrowed from the Motion Engine, reduced-motion static frames, diagnostics) and reusable raw-WebGL2 helpers (`FullscreenPass`, shader compilation, `computeBackingSize`, `hexToRgb01`). The "Sprint 018" systems described in the later sections of this document (`SceneRuntime`, `SceneManager`, `SceneGraph`, `RenderPipeline`, camera/asset services, Three.js and Rive adapters) and any "Sprint 018 progress" claims **do not exist in the code**; the only scene shipped is the procedural "Signal Horizon" hero. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) and [ADR-0003](./adr/0003-raw-webgl2-hero.md).

## 1. Overview
The Scene Engine is the orchestration layer responsible for managing visual scenes within the YSA STUDIO application. It acts as the backbone for any WebGL, Canvas2D, or DOM-based visual representations. It is fully decoupled from the React presentation layer, framework agnostic, and serves as the bridge between rendering technologies (Three.js, custom WebGL, Rive) and the application `Kernel`.

## 2. Motivation
As the application scales, maintaining multiple interactive backgrounds, 3D elements, and particle systems natively inside React components leads to:
- Render loop conflicts (multiple `requestAnimationFrame` instances).
- Memory leaks due to React's lifecycle mounting/unmounting WebGL contexts.
- Poor performance and tab-suspension handling.
- Difficulties in sharing resources (geometries, textures) between sections.

The Scene Engine solves this by centralizing the render loop, managing scene lifecycles deterministically, providing strict prioritization, and abstracting the underlying rendering technology.

## 3. Architecture

### 3.1. Core Components

- **SceneEngine**: The central controller. Owns the `FrameScheduler`, `TimeService`, `ViewportService`, `MetricsService`, and `SceneRegistry`. Implements `IHealthCheckable` for diagnostics.
- **FrameScheduler**: An execution pipeline defining a strictly deterministic execution order.
- **SceneRegistry**: Manages active, inactive, and disposed scenes. Evaluates Priority based on `SceneLayer`.
- **TimeService**: Canonical timing source for all engines (`deltaTime`, `elapsedTime`, `timeScale`, paused states).
- **ViewportService**: Single source of truth for window resize, aspect ratios, safe areas, and document visibility.
- **MetricsService**: FPS, Frame Time, Budget tracking.
- **BaseScene**: An abstract class implementing `IScene`. Defines the strict state machine and hook mappings to the execution pipeline.

### 3.2. State Machine & Extended Hooks

The `BaseScene` provides comprehensive and optional lifecycle extensions (`onBeforeInitialize`, `onInitialize`, `onAfterInitialize`, etc.) around the strict internal state machine to allow fine-grained hooks without increasing architectural coupling.

```mermaid
stateDiagram-v2
    [*] --> Uninitialized
    Uninitialized --> Initialized : initialize(SceneContext)
    Initialized --> Mounted : mount(container)
    Mounted --> Active : activate()
    Active --> Paused : pause()
    Paused --> Active : resume()
    Active --> Mounted : deactivate()
    Mounted --> Disposed : dispose()
    Active --> Disposed : dispose()
    Paused --> Disposed : dispose()
    Disposed --> [*]
```

### 3.3. Layer Priority System

Scenes are never sorted by registration order. They specify a `SceneLayer` (`background`, `world`, `effects`, `ui`, `overlay`, `debug`), which guarantees deterministic execution and visual overlap ordering.

### 3.4. Abstraction Protocols

- **Cameras**: The `ICamera` interface decouples generic camera data from specific implementations.
- **Renderer Capabilities**: An `IRenderer` declares its hardware limits via `RendererCapabilities`.
- **Assets**: Raw objects are not stored directly. The `AssetReference` interface acts as an intermediator.

### 3.5. Context Composition
The `SceneContext` passed to every scene is explicitly composed of small interface pieces (`IRenderContext`, `ITimeContext`, `IViewportContext`, `IAssetContext`, etc.), preventing it from becoming a bloated Service Locator and maintaining strict dependency boundaries.

### 3.6. Engine Metadata & Diagnostics
The Engine exposes a standard `EngineMetadata` interface (Version, APIs, Capabilities, Future Flags) and implements `IHealthCheckable` returning health statuses and diagnostic reports without throwing errors.

## 4. Render Loop & Performance
The Engine tick manages:
- **Visibility Suspension**: Native tab visibility pauses the `TimeService` rather than leaving the loop running inefficiently.
- **Delta Capping**: Prevents massive `deltaTime` jumps when returning to a tab.
- **Frame Budget**: The `MetricsService` monitors performance drops beyond the target budget.

## 5. Accessibility
The engine respects `prefers-reduced-motion` at initialization.

## 6. Error Handling
- **GPU Context Loss**: Handled via gracefully degraded diagnostic status.
- **Initialization Failure**: The strict state machine blocks invalid transitions.

## 7. Implementation Progress (Sprint 018)
The Scene Engine core logic has been established as a framework-agnostic package (`packages/scene-engine/`). 

### Key Systems Available
- **`SceneRuntime` & `SceneManager`**: High-level initialization and orchestration.
- **`SceneController`**: Programmatic API for Loading/Unloading/Activating scenes dynamically.
- **`SceneGraph` & `SceneGraphNode`**: Implements visibility and nested children tree traversal.
- **`RenderPipeline`**: Splits execution into deterministic loops (`PreUpdate` -> `Update` -> `Layout` -> `Render` etc.).
- **Adapters**: Strictly implements `IRenderAdapter`, `ICameraAdapter`, `IViewportAdapter`, `IAssetAdapter` ensuring zero dependencies on Browser/DOM.

**Next Steps**: Expand matrix computation libraries to properly compute nested `SceneGraphNode` transform multiplications.

## 8. Future Expansion
- **ParticleEngine / SoundEngine**: Sub-systems will simply register their hooks into the `FrameScheduler`.
- **WebGPU**: Forward compatibility via the agnostic `IRenderer` interface.
- **Event Bus Integration**: A decoupled pub/sub service to be attached to the `SceneContext` in Sprint 007.
