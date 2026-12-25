# RFC-009: Kernel Orchestration System

> **Implementation note (2026-12-23):** Implemented in `@ysa/kernel`: topological dependency resolution with explicit errors, two-phase lifecycle (`initialize` → `start`), per-engine boot timeout, critical-failure rollback, non-critical failure isolation, `suspend`/`resume`, diagnostics and kernel events. The `Platform` is injected into the kernel context from the composition root (no global singleton), and `EventBus` is supplied as infrastructure rather than being a separately registered engine. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) and [ADR-0001](./adr/0001-explicit-dependency-injection.md).

## 1. Executive Summary

As YSA STUDIO expands its high-performance visual core, the architecture requires a single, reliable orchestrator capable of managing engine lifecycles, satisfying dependencies, validating system sanity, and graceful error recovery. 

This RFC proposes and implements the **Kernel Orchestration System (Phase 1 Final Foundation)**: a framework-agnostic, pure TypeScript container and pipeline that governs all modules (Theme, Event, State, Motion, Interaction, Cursor, and Scene Engines) under a unified lifecycle state machine.

---

## 2. Architectural Design Goals

The Kernel Orchestration System is designed to strictly adhere to enterprise-level software engineering constraints:
1. **Framework Agnosticism**: Standard TypeScript only. Zero dependency on React, Astro, DOM, or browser global contexts.
2. **Deterministic Startup**: Engines are initialized in topological order derived from explicit dependencies.
3. **Fail-Fast Resolution**: Cycles, missing dependencies, and duplicate registrations are caught and rejected immediately *before* any bootstrap steps occur.
4. **Resilient Failure Recovery**: If any engine crashes during initialization or start, the system rolls back already-booted engines in reverse order to avoid memory leaks or orphaned event hooks.
5. **Standardized Diagnostics**: A centralized telemetry reporter aggregates diagnostics and real-time health checks from all sub-systems.

---

## 3. Dependency Graph & Resolution

The `DependencyResolver` implements Depth-First Search (DFS) topological sorting coupled with strict Cycle Detection and Missing Dependency Validation.

### Mermaid Diagram: System Boot Ordering Dependency Graph

```mermaid
graph TD;
    Kernel[Kernel Orchestration Core] --> Registry[Engine Registry];
    Registry --> DependencyResolver[Topological Sorter];
    
    EventEngine[Event Engine] --> ThemeEngine[Theme Engine];
    ThemeEngine --> StateEngine[State Engine];
    StateEngine --> MotionEngine[Motion Engine];
    MotionEngine --> InteractionEngine[Interaction Engine];
    InteractionEngine --> CursorEngine[Cursor Engine];
    CursorEngine --> SceneEngine[Scene Engine];
    
    SceneEngine --> AppReady[Application Ready State];
```

### Dependency Validation Matrix
* **Topological Sort**: Resolves deep chains of dependency references.
* **Cycle Detection**: Detects circular chains (e.g., A → B → A) and immediately throws an error before executing code.
* **Duplicate Prevention**: Rejects registering multiple engines under the same unique identifier.
* **Missing References**: Rejects boot sequence if any engine depends on an un-registered module.

---

## 4. Boot Sequence & Pipeline Execution

Bootstrap execution is split into two clean sequential phases to guarantee that all engines are configured before any of them begin asynchronous background executions.

```
       [Created State]
              │
              ▼
   Phase 1: Configuration & Initialization
   - Transition: Configured -> Initialized
   - Call initialize(container)
              │
              ▼
   Phase 2: Asynchronous Startup
   - Transition: Initialized -> Running
   - Call start()
              │
              ▼
       [Running State]
```

---

## 5. Lifecycle State Machine

Each engine is bound to a strict, non-reversible state machine managed by `LifecycleManager`:

```mermaid
stateDiagram-v2
    [*] --> Created
    Created --> Configured : Configure Event
    Configured --> Initialized : Initialize Hook
    Initialized --> Running : Start Hook
    Running --> Paused : Pause Hook
    Paused --> Running : Resume Hook
    Running --> Stopping : Stop Hook
    Paused --> Stopping : Stop Hook
    Stopping --> Disposed : Dispose Hook
    
    Created --> Failed : Crash
    Configured --> Failed : Crash
    Initialized --> Failed : Crash
    Running --> Failed : Crash
    Stopping --> Failed : Crash
    Failed --> Created : Recover / Reset
    Disposed --> [*]
```

---

## 6. Centralized Telemetry & Diagnostics

The `DiagnosticsAggregator` queries all engines to build a unified system overview:
1. **Aggregated Health Checks**: Returns a clean health payload tracking if the whole platform is fully operational.
2. **Boot Timing Report**: Details total boot latency, per-engine startup speeds, and automatically flags the slowest startup module.
3. **Memory Metrics**: Tracks garbage collection profiles and heap usage sizes in both Node.js and Browser environments.

---

## 7. Failure Recovery and Rollback Architecture

When a module experiences a fatal crash during the bootstrap sequence:
1. The startup halts immediately.
2. The Kernel marks the failed module's state as `Failed`.
3. The Kernel initiates a **graceful rollback** sequence.
4. Already booted modules are dismantled in **reverse topological order**, calling `stop()` and `dispose()`.
5. The system remains in `Failed` state, keeping diagnostic files and error logs intact for debugging.

---

## 8. Performance Budgets

To keep the portfolio launching within professional bounds, the following performance parameters are established:

| Phase / Engine | Maximum Budget |
| :--- | :--- |
| **Dependency Resolution** | < 2ms |
| **Theme Engine Init** | < 15ms |
| **State & Event Engine Init** | < 10ms |
| **Motion & Interaction Init** | < 30ms |
| **Scene Engine WebGL Boot** | < 150ms |
| **Total Kernel Bootstrap** | **< 250ms** |

---

## 9. Future Extensions

1. **Hot Engine Swapping**: Allow runtime swapping of engines (e.g. updating the Scene Engine on the fly).
2. **Asynchronous Parallel Stages**: Parallelize bootstrap paths for engines that have zero relative dependencies.
3. **Telemetry Push Hooks**: Support pushing real-time health telemetry payloads directly to cloud monitoring endpoints.
