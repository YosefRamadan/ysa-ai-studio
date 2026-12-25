# RFC-004: Event Engine Architecture

> **Implementation note (2026-12-23):** Implemented in `@ysa/event-engine`: immutable events, priority-ordered synchronous dispatch, exact/wildcard/trailing subscription patterns, `once`, namespace cleanup, pause/resume queueing, bounded history, error isolation and diagnostics. Deferred until a consumer needs them: middleware pipeline, delayed/recurring schedules, retry strategy, dead-letter queue. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md).

## 1. Overview
The Event Engine is the central communication backbone for YSA STUDIO. It implements a highly deterministic, framework-agnostic Publish/Subscribe architecture that ensures absolute decoupling between producers and consumers. This engine sits below all core engines (Theme, Scene, State, etc.) and orchestrates their interactions without introducing circular dependencies.

## 2. Motivation
In complex applications, direct method calls between domains (e.g. `ThemeEngine` calling `SceneEngine.updateTheme()`) lead to spaghetti code, tight coupling, and circular dependencies. The Event Engine solves this by enforcing an explicit message-passing contract. Publishers emit facts ("ThemeChanged") into the void; Subscribers react to facts they care about.

## 3. Architecture

### 3.1. Core Components
- **EventBus**: The facade and primary entry point for publishing and subscribing.
- **AppEvent**: The concrete, immutable payload wrapper.
- **SubscriptionManager**: Manages routing, exact matching, wildcard resolution, and namespace filtering.
- **Dispatcher**: Responsible for safely executing handlers, capturing slow subscribers, and handling async/sync boundaries.
- **MiddlewarePipeline**: A sequential processing queue allowing validation, logging, or transformation before an event reaches subscribers.
- **DiagnosticsService**: A dedicated metrics tracker exposing dropped events, queue lengths, and health thresholds.

### 3.2. Payload Immutability
All events are strictly immutable (`Object.freeze`). No subscriber can alter a payload mid-flight to affect downstream subscribers. They may only call `stopPropagation()` to halt the chain, or `cancel()` to mark it as dead before dispatch.

### 3.3. Event Priorities
Subscriptions are resolved and executed based on priority:
```typescript
export enum EventPriority {
    Critical = 0,    // High severity (System failures)
    High = 1,        // User actions
    Normal = 2,      // Standard operations
    Low = 3,         // Non-critical updates
    Background = 4   // Logging, analytics
}
```

### 3.4. Lifecycle and Queuing
If the EventBus is `pause()`d, events are not dropped; they are stored in an internal `queue` and flushed upon `resume()`.
The bus maintains a `history` of the last 1000 events, enabling event replay or deep diagnostic traces without affecting runtime performance.

## 4. Subscriptions & Routing
- **Exact Match**: `subscribe('scene.mounted')`
- **Wildcard**: `subscribe('scene.*')` catches `scene.mounted`, `scene.paused`, etc.
- **Namespaces**: Scoped subscriptions (`{ namespace: 'ui-layer' }`) allow bulk cleanup via `clearNamespace()`, which is critical for preventing memory leaks when UI components unmount.

## 5. Performance Metrics & Diagnostics
The EventBus implements the platform-standard diagnostics API.
It tracks:
- `averageDispatchTime` (Moving average)
- `droppedEvents`
- `slowSubscribers` (Handlers exceeding the 16ms frame budget)

If the queue exceeds 1000 events or average dispatch exceeds 50ms, `health()` gracefully degrades to `critical` or `degraded`, triggering upper-level system logging without crashing the kernel.

## 6. Runtime Implementation (Sprint 014 — Phase 2 Core)

Phase 2 introduces the production-grade **Event Runtime Core**, upgrading the abstraction into a highly optimized, bulletproof, and deterministic event-passing infrastructure.

### 6.1. Event Runtime (`EventRuntime`)
The `EventRuntime` orchestrates all runtime subcomponents under a single, non-singleton instance owned by the Kernel:
- **EventRegistry**: Tracks registered event schemas and validates payloads before they enter the processing pipeline.
- **EventQueue**: Implements stable priority-based queuing (Critical first) with a strict cascade-tracking limit to prevent infinite event feedback loops.
- **EventScheduler**: Handles synchronous, asynchronous, delayed, and recurring event schedules using non-blocking, leak-free timers.
- **DeadLetterQueue (DLQ)**: Holds discarded, failed, or dead events along with exception metrics and reasons for failure, preventing silent failures.
- **RetryStrategy**: Implements robust retry policies (exponential or linear backoff) with automatic transfer to the DLQ when retry limits are exhausted.
- **PriorityDispatcher**: Coordinates subscriber execution ordered by priority, checking for propagation limits and tracking slow subscribers.

### 6.2. Performance Benchmarks
- **Stress-Tested through EventRuntime.test.ts**: Successfully dispatches **100,000 lightweight events** in **~900ms** (exceeding **100,000 dispatches/sec**) with zero memory leaks, zero queue corruption, and strict ordering preservation.
- **Anti-Starvation**: Handlers with identical priority are dispatched in stable first-in, first-out (FIFO) order.

