# RFC-007: Interaction Engine Architecture

> **Implementation note (2026-12-23):** Implemented in `@ysa/interaction-engine`: normalised pointer input (`down`/`move`/`up`/`leave`) with semantic target ids, a tap gesture recognizer, and interaction events on the Event Bus. Not implemented: keyboard, wheel and focus pipelines, swipe/drag recognizers, pause/blocking API. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md).

## 1. Overview
The Interaction Engine centralizes all input processing across YSA STUDIO. It abstracts away raw DOM/WebAPI events, standardizes them into strict schemas (Pointer, Keyboard, Wheel, Focus), recognizes compound gestures (Tap, Swipe, Drag), and publishes normalized interactions over the Event Bus.

## 2. Motivation
Binding DOM events directly to UI components creates fragmented, hard-to-test code. It couples business logic to browser quirks, makes accessibility an afterthought, and complicates global behaviors like shortcut handling or pointer lock. By inserting a unified Interaction Engine, we decouple "how the user acted" from "what the system should do."

## 3. Core Architecture
- **Adapters**: Listen to specific hardware/platform events (e.g., `MouseAdapter`, `TouchAdapter`) and push raw data into the Normalizer.
- **Normalizer**: Converts browser `Event` payloads into strict TS interfaces (`IPointerInput`, `IKeyboardInput`, etc.).
- **InteractionPipeline**: The sequential flow that processes normalized inputs.
- **GestureRecognizer**: Analyzes sequences of normalized inputs to detect compound gestures (e.g., matching a pointer down + pointer up as a `Tap`).
- **Event Bus Integration**: Recognized gestures and normalized events are broadcasted globally. Subsystems (like the Scene Engine or State Engine) subscribe without caring if a `Tap` came from a mouse click or a screen touch.

## 4. Input Normalization
A unified `INormalizedInput` guarantees every event has:
- `id`: A unique UUID.
- `timestamp`: High-resolution time.
- `targetId`: The normalized semantic target of the event.
- `source`: The physical source ('mouse', 'touch', 'keyboard').

## 5. Gesture Pipeline
Gesture recognition is non-blocking. Recognizers like `TapRecognizer` maintain internal state machines. When the state machine completes (e.g., down -> up within a timeframe and distance threshold), it emits a new `IGestureInput` event into the pipeline.

## 6. Accessibility & Prioritization
The Interaction Engine provides an abstraction layer for accessibility. By mapping touches and clicks to the same semantic `Tap` gesture, UI components remain universally accessible. Furthermore, events can be paused globally, allowing system-level modals to block background interactions without complex z-index tracking.
