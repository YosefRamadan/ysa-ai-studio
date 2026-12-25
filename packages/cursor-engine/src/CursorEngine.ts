import type { EventBus } from '@ysa/event-engine';
import { INTERACTION_EVENTS } from '@ysa/interaction-engine';
import type { NormalizedPointerInput } from '@ysa/interaction-engine';
import type { MotionEngine, MotionHandle } from '@ysa/motion-engine';
import type { Platform, Unsubscribe } from '@ysa/platform';
import { MagneticField } from './magnetic';
import type { CursorRole, MagneticEvaluation, MagneticTargetOptions } from './magnetic';
import { CURSOR_PHYSICS, FollowSpring } from './physics';

export type CursorState = 'idle' | 'moving' | 'hover' | 'pressed' | 'hidden' | 'disposed';

export interface CursorSnapshot {
  /** Raw pointer position — the dot is rendered here with zero lag. */
  readonly pointerX: number;
  readonly pointerY: number;
  /** Smoothed ring position. */
  readonly ringX: number;
  readonly ringY: number;
  readonly state: CursorState;
  readonly visible: boolean;
  readonly pressed: boolean;
  readonly targetId: string | null;
  /** Semantic role of the hovered target (CTA, link, interactive area, text), or null. */
  readonly role: CursorRole | null;
  readonly ringScale: number;
}

export interface CursorDiagnostics {
  readonly state: CursorState;
  readonly enabled: boolean;
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly targetId: string | null;
  readonly magneticTargets: number;
  readonly fps: number;
}

export interface CursorEngineOptions {
  readonly platform: Platform;
  readonly events: EventBus;
  readonly motion: MotionEngine;
  readonly onError?: (error: unknown) => void;
}

export const CURSOR_EVENTS = Object.freeze({
  stateChanged: 'cursor.state.changed',
  magneticTargetActive: 'cursor.magnetic.activated',
} as const);

export const CURSOR_POINTER_QUERIES = Object.freeze({
  fine: '(pointer: fine)',
  hover: '(hover: hover)',
});

/**
 * Cursor Engine (RFC-008) — implemented slice:
 *  - spring-driven ring + zero-lag dot driven by the shared Motion Engine loop
 *  - magnetic target field with priority, falloff and cached rects
 *  - state machine: idle -> moving -> hover -> pressed -> hidden (+ disposed)
 *  - disabled on coarse pointers, touch devices and reduced motion; the native
 *    cursor is only hidden while the custom cursor is actually visible
 *  - zero React re-renders: the UI layer subscribes and writes transforms directly
 *
 * Deferred: trails, blend-mode effects, dragging/loading states, multi-layer
 * adapters (see docs/IMPLEMENTATION_STATUS.md).
 */
export class CursorEngine {
  private readonly platform: Platform;
  private readonly events: EventBus;
  private readonly motion: MotionEngine;
  private readonly onError: ((error: unknown) => void) | undefined;
  private readonly field = new MagneticField();
  private readonly unsubscribes: Unsubscribe[] = [];
  private readonly listeners = new Set<(snapshot: CursorSnapshot) => void>();

  private readonly ringX: FollowSpring;
  private readonly ringY: FollowSpring;

  private readonly snapshot: {
    pointerX: number;
    pointerY: number;
    ringX: number;
    ringY: number;
    state: CursorState;
    visible: boolean;
    pressed: boolean;
    targetId: string | null;
    role: CursorRole | null;
    ringScale: number;
  } = {
    pointerX: 0,
    pointerY: 0,
    ringX: 0,
    ringY: 0,
    state: 'idle',
    visible: false,
    pressed: false,
    targetId: null,
    role: null,
    ringScale: 1,
  };

  private started = false;
  private suspended = false;
  private disposed = false;
  private finePointer = false;
  private reduced = false;
  private enabled = false;
  private pointerInside = false;
  private pressed = false;
  private rawX = 0;
  private rawY = 0;
  private loopHandle: MotionHandle | null = null;
  private scale = 1;
  private activeRole: CursorRole | null = null;
  private evaluation: MagneticEvaluation = {
    targetId: null,
    role: null,
    hovered: false,
    x: 0,
    y: 0,
    hoverScale: 1,
  };

  constructor(options: CursorEngineOptions) {
    this.platform = options.platform;
    this.events = options.events;
    this.motion = options.motion;
    this.onError = options.onError;

    this.ringX = new FollowSpring({ ...CURSOR_PHYSICS.ring, initial: 0 });
    this.ringY = new FollowSpring({ ...CURSOR_PHYSICS.ring, initial: 0 });
  }

  initialize(): void {
    const media = this.platform.mediaQuery;
    this.finePointer =
      media.matches(CURSOR_POINTER_QUERIES.fine) && media.matches(CURSOR_POINTER_QUERIES.hover);
    this.reduced = this.motion.reducedMotion;

    const updatePointerCapability = (): void => {
      this.finePointer =
        media.matches(CURSOR_POINTER_QUERIES.fine) && media.matches(CURSOR_POINTER_QUERIES.hover);
      this.syncEnabled();
    };
    this.unsubscribes.push(media.subscribe(CURSOR_POINTER_QUERIES.fine, updatePointerCapability));
    this.unsubscribes.push(media.subscribe(CURSOR_POINTER_QUERIES.hover, updatePointerCapability));
    this.unsubscribes.push(
      this.motion.subscribeReducedMotion((reduced) => {
        this.reduced = reduced;
        this.syncEnabled();
      }),
    );

    this.unsubscribes.push(
      this.events.subscribe<NormalizedPointerInput>(INTERACTION_EVENTS.pointerDown, (event) => {
        this.handleDown(event.payload);
      }),
    );
    this.unsubscribes.push(
      this.events.subscribe<NormalizedPointerInput>(INTERACTION_EVENTS.pointerMove, (event) => {
        this.handleMove(event.payload);
      }),
    );
    this.unsubscribes.push(
      this.events.subscribe<NormalizedPointerInput>(INTERACTION_EVENTS.pointerUp, (event) => {
        this.handleUp(event.payload);
      }),
    );
    this.unsubscribes.push(
      this.events.subscribe(INTERACTION_EVENTS.pointerLeave, () => this.handleLeave()),
    );
  }

  start(): void {
    this.started = true;
    this.syncEnabled();
  }

  /** Kernel suspend hook. */
  pause(): void {
    this.suspended = true;
    this.releaseLoop();
  }

  /** Kernel resume hook. */
  resume(): void {
    this.suspended = false;
    if (this.enabled && this.pointerInside) this.ensureLoop();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.releaseLoop();
    for (const unsubscribe of this.unsubscribes) unsubscribe();
    this.unsubscribes.length = 0;
    this.field.clear();
    this.listeners.clear();
    this.enabled = false;
    this.pointerInside = false;
    this.setNativeCursor();
    this.syncRoleAttribute(null);
    this.snapshot.role = null;
    this.snapshot.visible = false;
    this.transition('disposed');
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getState(): CursorState {
    return this.snapshot.state;
  }

  /** Target rects are cached; call after scroll/resize so magnetism stays accurate. */
  refreshTargets(): void {
    this.field.refresh();
  }

  registerMagneticTarget(options: MagneticTargetOptions): () => void {
    const dispose = this.field.add(options);
    return () => {
      dispose();
      if (this.snapshot.targetId === options.id) this.snapshot.targetId = null;
    };
  }

  /** Subscribe to per-frame cursor state. The snapshot object is reused — do not retain it. */
  subscribe(listener: (snapshot: CursorSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): Readonly<CursorSnapshot> {
    return this.snapshot;
  }

  diagnostics(): CursorDiagnostics {
    return {
      state: this.snapshot.state,
      enabled: this.enabled,
      visible: this.snapshot.visible,
      x: this.snapshot.pointerX,
      y: this.snapshot.pointerY,
      targetId: this.snapshot.targetId,
      magneticTargets: this.field.size(),
      fps: this.motion.stats().fps,
    };
  }

  private syncEnabled(): void {
    const next = this.started && this.finePointer && !this.reduced && !this.disposed;
    if (next === this.enabled) return;
    this.enabled = next;
    if (!next) {
      this.pointerInside = false;
      this.pressed = false;
      this.releaseLoop();
      this.setNativeCursor();
      this.syncRoleAttribute(null);
      this.snapshot.visible = false;
      this.snapshot.pressed = false;
      this.snapshot.role = null;
      this.snapshot.state = this.disposed ? 'disposed' : 'idle';
      this.publish();
    }
  }

  private setPointer(x: number, y: number): void {
    this.rawX = x;
    this.rawY = y;
    this.snapshot.pointerX = x;
    this.snapshot.pointerY = y;
  }

  private handleMove(input: NormalizedPointerInput): void {
    if (!this.enabled || this.suspended) return;
    if (!this.pointerInside) {
      this.pointerInside = true;
      // First entry: start the ring spring at the pointer so it does not fly in from (0,0).
      this.ringX.snap(input.x);
      this.ringY.snap(input.y);
      this.snapshot.ringX = input.x;
      this.snapshot.ringY = input.y;
      this.platform.dom.setRootAttribute('data-cursor', 'custom');
      this.ensureLoop();
    }
    this.setPointer(input.x, input.y);
    this.snapshot.visible = true;
    if (this.snapshot.state === 'idle' || this.snapshot.state === 'hidden') {
      this.transition('moving');
    }
    this.publish();
  }

  private handleDown(input: NormalizedPointerInput): void {
    if (!this.enabled || this.suspended) return;
    this.setPointer(input.x, input.y);
    this.pressed = true;
    this.snapshot.pressed = true;
    this.transition('pressed');
    this.ensureLoop();
    this.publish();
  }

  private handleUp(input: NormalizedPointerInput): void {
    if (!this.enabled || this.suspended) return;
    this.setPointer(input.x, input.y);
    this.pressed = false;
    this.snapshot.pressed = false;
    this.transition(this.evaluation.hovered ? 'hover' : 'moving');
    this.publish();
  }

  private handleLeave(): void {
    if (!this.enabled) return;
    this.pointerInside = false;
    this.pressed = false;
    this.snapshot.pressed = false;
    this.releaseLoop();
    this.setNativeCursor();
    this.syncRoleAttribute(null);
    this.snapshot.role = null;
    this.snapshot.visible = false;
    this.transition('hidden');
    this.publish();
  }

  private ensureLoop(): void {
    if (this.loopHandle || !this.enabled || this.suspended || !this.pointerInside) return;
    this.loopHandle = this.motion.schedule({
      priority: 'high',
      infinite: true,
      step: (dt) => {
        this.tick(dt);
        return true;
      },
      finish: () => undefined,
      cancel: () => undefined,
    });
  }

  private releaseLoop(): void {
    if (!this.loopHandle) return;
    const handle = this.loopHandle;
    this.loopHandle = null;
    handle.cancel();
  }

  private tick(dt: number): void {
    // The motion engine cancels infinite animations under reduced motion; make
    // sure a stale handle never keeps ticking.
    if (!this.enabled || !this.pointerInside) {
      this.loopHandle = null;
      return;
    }

    const px = this.rawX;
    const py = this.rawY;
    const evaluation = this.field.evaluate(px, py);
    this.evaluation = evaluation;

    // The root role attribute lets CSS restyle the ring/dot per semantic zone
    // without any React render. It is only set while the pointer is actually
    // inside a target: a magnetic halo alone never changes the cursor's look.
    const hoveredRole = evaluation.hovered ? evaluation.role : null;
    this.syncRoleAttribute(hoveredRole);
    this.snapshot.role = hoveredRole;

    const ringX = this.ringX.step(evaluation.x, dt);
    const ringY = this.ringY.step(evaluation.y, dt);

    const targetScale = this.pressed ? 0.82 : evaluation.hovered ? evaluation.hoverScale : 1;
    this.scale += (targetScale - this.scale) * Math.min(1, dt / 90);

    this.snapshot.ringX = ringX;
    this.snapshot.ringY = ringY;
    // The dot is the hand: it is always rendered at the raw pointer coordinates.
    this.snapshot.pointerX = px;
    this.snapshot.pointerY = py;

    if (evaluation.targetId !== this.snapshot.targetId) {
      this.snapshot.targetId = evaluation.targetId;
      this.events.emit(CURSOR_EVENTS.magneticTargetActive, {
        targetId: evaluation.targetId,
        hovered: evaluation.hovered,
      });
    }

    if (!this.pressed) {
      const next = evaluation.hovered ? 'hover' : 'moving';
      if (next !== this.snapshot.state) this.transition(next);
    }

    this.publish();
  }

  private transition(next: CursorState): void {
    if (this.snapshot.state === next) return;
    const previous = this.snapshot.state;
    this.snapshot.state = next;
    this.events.emit(CURSOR_EVENTS.stateChanged, { state: next, previous });
    this.publish();
  }

  private publish(): void {
    this.snapshot.ringScale = this.scale;
    for (const listener of [...this.listeners]) {
      try {
        listener(this.snapshot);
      } catch (error) {
        this.onError?.(error);
      }
    }
  }

  private setNativeCursor(): void {
    this.platform.dom.setRootAttribute('data-cursor', null);
  }

  private syncRoleAttribute(role: CursorRole | null): void {
    if (role === this.activeRole) return;
    this.activeRole = role;
    this.platform.dom.setRootAttribute('data-cursor-role', role);
  }
}
