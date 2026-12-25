import type { Platform, PointerSample, PointerType, Unsubscribe } from '@ysa/platform';
import type { EventBus } from '@ysa/event-engine';

export type PointerPhase = 'down' | 'move' | 'up' | 'leave';

/** Normalized pointer input (RFC-007). Every listener sees the same shape on every device. */
export interface NormalizedPointerInput {
  /** Monotonic per-session id, prefixed for readability in event logs. */
  readonly id: string;
  readonly timestamp: number;
  readonly source: PointerType;
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly phase: PointerPhase;
  /** Semantic target id resolved by the injected resolver, or `null` when unavailable. */
  readonly targetId: string | null;
}

export interface TapGesture {
  readonly id: string;
  readonly type: 'tap';
  readonly timestamp: number;
  readonly source: PointerType;
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly targetId: string | null;
  readonly durationMs: number;
}

export type GestureInput = TapGesture;

export interface InteractionEventPayloads {
  'interaction.pointer.down': NormalizedPointerInput;
  'interaction.pointer.move': NormalizedPointerInput;
  'interaction.pointer.up': NormalizedPointerInput;
  'interaction.pointer.leave': { readonly timestamp: number; readonly source: 'pointer' };
  'interaction.tap': TapGesture;
}

export const INTERACTION_EVENTS = Object.freeze({
  pointerDown: 'interaction.pointer.down',
  pointerMove: 'interaction.pointer.move',
  pointerUp: 'interaction.pointer.up',
  pointerLeave: 'interaction.pointer.leave',
  tap: 'interaction.tap',
} as const);

export interface InteractionEngineOptions {
  readonly platform: Platform;
  readonly events: EventBus;
  /** Optional DOM-side resolver mapping a pointer sample to a semantic target id. */
  readonly resolveTarget?: (sample: PointerSample) => string | null;
  readonly tapMaxDurationMs?: number;
  readonly tapMaxDistancePx?: number;
}

interface PointerSession {
  readonly pointerId: number;
  readonly source: PointerType;
  readonly startX: number;
  readonly startY: number;
  readonly startTime: number;
  readonly targetId: string | null;
  maxDistance: number;
}

let tapSessionCounter = 0;

export const TAP_DEFAULTS = Object.freeze({
  maxDurationMs: 350,
  maxDistancePx: 10,
});

/**
 * TapRecognizer state machine (RFC-007).
 * Pure and deterministic: feed it normalized inputs, receive gestures.
 */
export class TapRecognizer {
  private session: PointerSession | null = null;
  private readonly maxDurationMs: number;
  private readonly maxDistancePx: number;
  private readonly makeId: () => string;

  constructor(
    options: { maxDurationMs?: number; maxDistancePx?: number; makeId?: () => string } = {},
  ) {
    this.maxDurationMs = options.maxDurationMs ?? TAP_DEFAULTS.maxDurationMs;
    this.maxDistancePx = options.maxDistancePx ?? TAP_DEFAULTS.maxDistancePx;
    this.makeId =
      options.makeId ??
      (() => {
        tapSessionCounter += 1;
        return `gesture-${tapSessionCounter}`;
      });
  }

  /** Feed a normalized input. Returns a Tap gesture when one completes. */
  push(input: NormalizedPointerInput): TapGesture | null {
    switch (input.phase) {
      case 'down': {
        this.session = {
          pointerId: input.pointerId,
          source: input.source,
          startX: input.x,
          startY: input.y,
          startTime: input.timestamp,
          targetId: input.targetId,
          maxDistance: 0,
        };
        return null;
      }
      case 'move': {
        const session = this.session;
        if (!session || session.pointerId !== input.pointerId) return null;
        const distance = Math.hypot(input.x - session.startX, input.y - session.startY);
        session.maxDistance = Math.max(session.maxDistance, distance);
        return null;
      }
      case 'up': {
        const session = this.session;
        this.session = null;
        if (!session || session.pointerId !== input.pointerId) return null;
        const distance = Math.max(
          session.maxDistance,
          Math.hypot(input.x - session.startX, input.y - session.startY),
        );
        const durationMs = Math.max(0, input.timestamp - session.startTime);
        if (durationMs > this.maxDurationMs || distance > this.maxDistancePx) return null;
        return {
          id: this.makeId(),
          type: 'tap',
          timestamp: input.timestamp,
          source: input.source,
          pointerId: input.pointerId,
          x: input.x,
          y: input.y,
          targetId: input.targetId ?? session.targetId,
          durationMs,
        };
      }
      case 'leave': {
        this.session = null;
        return null;
      }
    }
  }

  cancel(): void {
    this.session = null;
  }
}

/**
 * Interaction Engine (RFC-007) — implemented slice:
 *  - pointer normalization from the injected Platform pointer adapter
 *  - tap gesture recognition (down -> up within time + distance thresholds)
 *  - global pause/resume gate (modals or overlays can block background input)
 *  - normalized events broadcast on the Event Bus
 *
 * Deferred: keyboard/wheel adapters, swipe/drag/long-press recognizers, focus
 * normalization (see docs/IMPLEMENTATION_STATUS.md).
 */
export class InteractionEngine {
  private readonly platform: Platform;
  private readonly events: EventBus;
  private readonly resolveTarget: ((sample: PointerSample) => string | null) | undefined;
  private readonly recognizer: TapRecognizer;
  private readonly unsubscribes: Unsubscribe[] = [];
  private sequence = 0;
  private started = false;
  private blocked = false;

  constructor(options: InteractionEngineOptions) {
    this.platform = options.platform;
    this.events = options.events;
    this.resolveTarget = options.resolveTarget;
    const makeId = (): string => {
      this.sequence += 1;
      return `gesture-${this.sequence}`;
    };
    this.recognizer = new TapRecognizer({
      ...(options.tapMaxDurationMs !== undefined
        ? { maxDurationMs: options.tapMaxDurationMs }
        : {}),
      ...(options.tapMaxDistancePx !== undefined
        ? { maxDistancePx: options.tapMaxDistancePx }
        : {}),
      makeId,
    });
  }

  initialize(): void {
    const unsubscribe = this.platform.pointer.subscribe({
      move: (sample) => this.normalize(sample, 'move'),
      down: (sample) => this.normalize(sample, 'down'),
      up: (sample) => this.normalize(sample, 'up'),
      leave: () => this.handleLeave(),
    });
    this.unsubscribes.push(unsubscribe);
  }

  start(): void {
    this.started = true;
  }

  pause(): void {
    // Kernel suspend: stop dispatching inputs entirely.
    this.blocked = true;
    this.recognizer.cancel();
  }

  resume(): void {
    this.blocked = false;
  }

  /** Explicit input gate used by overlays (e.g. mobile navigation drawer). */
  setBlocked(blocked: boolean): void {
    this.blocked = blocked;
    if (blocked) this.recognizer.cancel();
  }

  isBlocked(): boolean {
    return this.blocked;
  }

  dispose(): void {
    for (const unsubscribe of this.unsubscribes) unsubscribe();
    this.unsubscribes.length = 0;
    this.recognizer.cancel();
    this.started = false;
  }

  private normalize(sample: PointerSample, phase: PointerPhase): void {
    if (!this.started || this.blocked) return;
    this.sequence += 1;
    const input: NormalizedPointerInput = Object.freeze({
      id: `input-${this.sequence}`,
      timestamp: sample.timestamp,
      source: sample.pointerType,
      pointerId: sample.id,
      x: sample.x,
      y: sample.y,
      phase,
      targetId: this.resolveTarget ? this.resolveTarget(sample) : null,
    });

    switch (phase) {
      case 'down':
        this.events.emit(INTERACTION_EVENTS.pointerDown, input);
        break;
      case 'move':
        this.events.emit(INTERACTION_EVENTS.pointerMove, input);
        break;
      case 'up':
        this.events.emit(INTERACTION_EVENTS.pointerUp, input);
        break;
      default:
        break;
    }

    const gesture = this.recognizer.push(input);
    if (gesture) this.events.emit(INTERACTION_EVENTS.tap, gesture);
  }

  private handleLeave(): void {
    if (!this.started || this.blocked) return;
    this.recognizer.cancel();
    this.events.emit(INTERACTION_EVENTS.pointerLeave, {
      timestamp: this.platform.raf.now(),
      source: 'pointer',
    });
  }
}
