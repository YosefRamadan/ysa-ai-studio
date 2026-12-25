# RFC-001: Core Engine Registry Architecture

> **Implementation note (2026-12-23):** The registry role is fulfilled by `Kernel` (`@ysa/kernel`): dependency-ordered boot, duplicate/cycle/missing-dependency rejection, failure isolation and diagnostics. The global registry/singleton described below was replaced by explicit dependency injection through one composition root (`bootAppRuntime()`), and `EventBus` is kernel infrastructure rather than a registered engine. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) and [ADR-0001](./adr/0001-explicit-dependency-injection.md).

**Author:** Principal Software Architect  
**Status:** Proposed (reference design; implementation differs as noted above)  
**Date:** Current  
**Area:** Core Architecture / Infrastructure  

---

## 1. Context and Motivation: Why an Engine Registry is Needed

In YSA STUDIO's modular monorepo architecture, the application is divided into independent, decoupled "Engines" (Theme, Motion, Cursor, Interaction, Scene, Sound, Particle). As the system scales, these engines inevitably require interaction. For example, the `CursorEngine` depends on the `InteractionEngine` for scroll metrics, and the `SceneEngine` depends on the `MotionEngine` for timeline orchestration.

Without a centralized orchestrator, we face several critical architectural risks:
1. **Initialization Race Conditions:** If the `SceneEngine` boots before the `InteractionEngine`, scroll-linked animations will crash or behave unpredictably.
2. **Tight Coupling:** Direct imports between engines (`import { cursorEngine } from '@ysa/cursor-engine'`) create a monolithic, tightly coupled system, destroying our ability to drop certain engines for lighter applications (e.g., a SaaS dashboard).
3. **Circular Dependencies:** Ad-hoc imports quickly lead to circular dependency loops, crashing the bundler or causing infinite recursion at runtime.
4. **Lifecycle Chaos:** Managing memory leaks, pausing the application (e.g., tab backgrounding), or tearing down WebGL contexts becomes impossible without a unified lifecycle manager.

The **Engine Registry** solves this by acting as the central nervous system of the application: a strictly-typed, dependency-aware bootstrap orchestrator.

---

## 2. Responsibilities

The Engine Registry is strictly responsible for:
- **Dependency Graph Resolution:** Constructing a Directed Acyclic Graph (DAG) of all registered engines.
- **Topological Sorting:** Determining the exact sequence in which engines must be booted to guarantee dependencies are met.
- **Lifecycle Management:** Propagating boot, suspend, resume, and teardown signals across the ecosystem.
- **Engine Locating:** Providing a decoupled, type-safe lookup mechanism for engines to communicate with one another without direct file imports.
- **Circuit Breaking:** Detecting catastrophic engine failures and halting or degrading the boot sequence safely.

---

## 3. Public API (Conceptual Design)

The registry exposes a minimal, declarative API. *(Note: Signatures are conceptual definitions, not implementation code).*

* `register(engineManifest)`: Accepts an engine definition containing its ID, required dependencies, optional dependencies, and lifecycle hooks.
* `get(engineId)`: Retrieves a booted engine instance. Throws an error if accessed before the engine is ready or if the engine was not registered.
* `boot()`: Initiates the topological sort and asynchronous boot sequence.
* `shutdown()`: Triggers the teardown sequence in reverse topological order.
* `suspend()` / `resume()`: Global lifecycle triggers for performance optimization (e.g., document visibility changes).

---

## 4. Lifecycle

Every Engine inside the Registry follows a strict, deterministic state machine:

1. **`REGISTERED`**: The engine manifest is loaded into the registry. Dependencies are known, but no memory is allocated.
2. **`RESOLVING`**: The registry calculates the DAG.
3. **`INITIALIZING`**: The engine's `onBoot` hook is called. It is provided with references to its requested dependencies.
4. **`READY`**: The engine has successfully booted.
5. **`RUNNING`**: The global boot sequence is complete; the system is active.
6. **`SUSPENDED`**: The system is paused (e.g., user switched tabs). WebGL loops stop; DOM listeners detach.
7. **`DESTROYED`**: The engine's `onTeardown` hook is executed. Memory is freed.

---

## 5. Registration Process & Engine Discovery

**Registration:**
Engines do not auto-register themselves. Implicit auto-discovery (e.g., via file scanning or dynamic imports) introduces unpredictability and breaks aggressive tree-shaking (Webpack/Vite/Rollup).

Instead, registration is **Explicit and Centralized**. At the entry point of the application (e.g., `apps/web/src/bootstrap.ts`), the developer explicitly registers the required engines for that specific application context.

**Discovery:**
Once registered, engines discover each other via the Registry's lookup method provided during the `onBoot` phase, rather than global variables or direct imports.

---

## 6. Initialization Order & Dependency Resolution

Upon calling `boot()`, the Registry performs a **Topological Sort** based on the dependency arrays provided in each engine's manifest.

**Dependency Resolution Rules:**
- **Strict DAG Requirement:** If a cycle is detected (Engine A -> Engine B -> Engine A), the Registry instantly throws a fatal error and halts the boot. Circular dependencies represent an architectural flaw and are not permitted.
- **Required vs. Optional:** Engines can declare optional dependencies. If an optional dependency is missing, the engine boots without it. If a required dependency is missing, the boot sequence halts.
- **Async Booting:** Initialization happens sequentially (or in parallel for nodes with no shared dependencies) using asynchronous hooks, ensuring heavy setups (like WebGL shader compilation) do not block the main thread.

---

## 7. Error Handling

The Registry implements an isolated fault-tolerance strategy:

- **Boot Failures:** If a critical engine (e.g., `ThemeEngine`) fails to boot, the Registry aborts the entire sequence and triggers a global `SYSTEM:CRITICAL_FAILURE` event, rendering a static fallback UI.
- **Non-Critical Failures:** If an optional engine (e.g., `ParticleEngine`) fails, the Registry logs a warning, flags the engine as `FAILED`, and continues booting the rest of the application. The application degrades gracefully (the cinematic experience continues without background particles).
- **Timeout Protection:** Every engine's boot sequence is wrapped in a timeout promise (e.g., 2000ms). If an engine hangs, it is treated as a failure.

---

## 8. Extensibility

The Registry is agnostic to what an "Engine" is. This ensures future scalability:
- **New Apps:** A game landing page can register a custom `PhysicsEngine`.
- **Environment Targeting:** A low-end device could dynamically choose to register a `LiteSceneEngine` instead of the full `SceneEngine`.
- **Middleware:** The Registry can accept middleware to log boot times, profile memory usage during development, or emit telemetry data.

---

## 9. Testing Strategy

- **Unit Testing the Registry:** The topological sorting algorithm, circular dependency detection, and timeout handling will be heavily unit-tested using mock engines.
- **Engine Isolation Testing:** Because engines receive their dependencies via the Registry during `onBoot`, we can easily inject mocked dependencies (e.g., a mock `InteractionEngine` that simulates scrolling) when unit testing the `CursorEngine`.
- **Integration Testing:** End-to-end tests will verify the complete lifecycle (boot -> suspend -> resume -> shutdown) ensuring no memory leaks occur.

---

## 10. Performance Considerations

- **Negligible Overhead:** A topological sort on a graph of 10-20 engines takes less than 1 millisecond.
- **Parallel Booting:** Independent branches of the dependency graph (e.g., `SoundEngine` and `ThemeEngine` might not depend on each other) can be booted concurrently using `Promise.all()`, minimizing total TTI (Time to Interactive).
- **Tree-Shaking:** Because registration is explicit, bundlers can entirely drop the code for unused engines.

---

## 11. Alternatives Considered & Tradeoffs

### Alternative A: React Context / Provider Pattern
* **Concept:** Wrapping the application in nested providers (`<ThemeProvider><MotionProvider><SceneProvider>...`).
* **Tradeoffs:** 
  * *Pros:* Native to React, easy to grasp.
  * *Cons:* Causes "Provider Hell" (deep DOM nesting). Crucially, it locks our Core Engines into the React ecosystem, making it impossible to use them in vanilla JS workers or other frameworks. It also triggers massive re-renders if context values change. **(Rejected)**

### Alternative B: Direct Imports (The Monolith)
* **Concept:** Engines simply import each other at the top of their files.
* **Tradeoffs:**
  * *Pros:* Zero overhead, absolute simplest implementation.
  * *Cons:* Guaranteed circular dependencies. Impossible to conditionally load or mock engines. Creates a monolithic bundle. **(Rejected)**

### Alternative C: Global Window Object (`window.YSA.engines`)
* **Concept:** Engines attach themselves to the `window` object upon initialization.
* **Tradeoffs:**
  * *Pros:* Easy cross-communication.
  * *Cons:* Complete loss of type safety. Unpredictable initialization order. Highly fragile and anti-pattern in modern ESM environments. **(Rejected)**

**Conclusion:** The formal **Engine Registry (Inversion of Control)** is the only approach that satisfies our requirements for strict type safety, predictable lifecycle sequencing, decoupled architecture, and framework-agnostic execution.

---

## 12. Architecture Diagram (UML)

```mermaid
classDiagram
    class EngineRegistry {
        -Map registeredEngines
        -Map bootedInstances
        +register(manifest)
        +boot() Promise
        +suspend()
        +shutdown()
        -buildDependencyGraph()
        -detectCircularDependencies()
    }

    class EngineManifest {
        +String id
        +List requiredDependencies
        +List optionalDependencies
        +Function onBoot
        +Function onSuspend
        +Function onTeardown
    }

    class InteractionEngine {
        <<Engine>>
        +scrollPosition
        +pointerPosition
    }

    class CursorEngine {
        <<Engine>>
        -InteractionEngine dependency
        +setCursorState()
    }

    class SceneEngine {
        <<Engine>>
        -MotionEngine dependency
        -InteractionEngine dependency
        +render()
    }

    EngineRegistry "1" *-- "many" EngineManifest : Validates & Sorts
    EngineManifest <|.. InteractionEngine : Implements
    EngineManifest <|.. CursorEngine : Implements
    EngineManifest <|.. SceneEngine : Implements
    CursorEngine ..> InteractionEngine : Depends on
    SceneEngine ..> InteractionEngine : Depends on
```

```mermaid
sequenceDiagram
    participant App as Application (Astro/React)
    participant Registry as EngineRegistry
    participant Core as Core Engines (Theme/Interaction)
    participant Dependant as Dependant Engines (Cursor/Scene)

    App->>Registry: register(ThemeEngine)
    App->>Registry: register(InteractionEngine)
    App->>Registry: register(CursorEngine, dependsOn: [Interaction])
    App->>Registry: register(SceneEngine, dependsOn: [Interaction, Motion])
    App->>Registry: boot()
    
    Note over Registry: Registry performs Topological Sort
    Note over Registry: Detects No Circular Dependencies
    
    Registry->>Core: onBoot() (Parallel execution)
    Core-->>Registry: Status: READY
    
    Registry->>Dependant: onBoot(dependencies) (Sequential/Parallel)
    Dependant-->>Registry: Status: READY
    
    Registry-->>App: Boot Sequence Complete
    Note over App: UI Skeleton Removed, Experience Begins
```
