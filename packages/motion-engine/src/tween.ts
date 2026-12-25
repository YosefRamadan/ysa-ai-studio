import { SpringSolver } from './spring';
import type { SpringConfig } from './spring';
import { resolveEasing } from './types';
import type { Easing, MotionAnimation, MotionPriority } from './types';

export interface TweenOptions {
  readonly from: number;
  readonly to: number;
  readonly durationMs: number;
  readonly delayMs?: number;
  readonly easing?: Easing;
  readonly priority?: MotionPriority;
  readonly onUpdate?: (value: number, progress: number) => void;
  readonly onComplete?: () => void;
}

/**
 * Numeric, duration-based interpolation. Emits its initial value synchronously
 * on construction so driven properties never show a stale first frame.
 */
export class Tween implements MotionAnimation {
  readonly priority: MotionPriority;
  readonly infinite = false;
  readonly durationMs: number;
  private readonly delayMs: number;
  private readonly easing: ReturnType<typeof resolveEasing>;
  private readonly from: number;
  private readonly to: number;
  private readonly onUpdate: ((value: number, progress: number) => void) | undefined;
  private readonly onComplete: (() => void) | undefined;

  private elapsed = -1;
  private finished = false;
  private cancelled = false;

  constructor(options: TweenOptions) {
    this.from = options.from;
    this.to = options.to;
    this.durationMs = Math.max(0, options.durationMs);
    this.delayMs = Math.max(0, options.delayMs ?? 0);
    this.easing = resolveEasing(options.easing);
    this.priority = options.priority ?? 'normal';
    this.onUpdate = options.onUpdate;
    this.onComplete = options.onComplete;
    this.elapsed = 0;
    // Apply the starting frame (delay-aware).
    this.emitProgress(0);
  }

  get value(): number {
    if (this.finished || this.durationMs === 0) return this.to;
    const t = Math.min(1, Math.max(0, (this.elapsed - this.delayMs) / this.durationMs));
    return this.from + (this.to - this.from) * this.easing(t);
  }

  step(dt: number): boolean {
    if (this.finished || this.cancelled) return false;
    this.elapsed += Math.max(0, dt);
    if (this.elapsed < this.delayMs) return true;
    const t =
      this.durationMs === 0 ? 1 : Math.min(1, (this.elapsed - this.delayMs) / this.durationMs);
    this.emitProgress(t);
    if (t >= 1) {
      this.finished = true;
      this.onComplete?.();
      return false;
    }
    return true;
  }

  finish(): void {
    if (this.finished || this.cancelled) return;
    this.finished = true;
    this.elapsed = this.delayMs + this.durationMs;
    this.onUpdate?.(this.to, 1);
    this.onComplete?.();
  }

  cancel(): void {
    this.cancelled = true;
  }

  private emitProgress(t: number): void {
    const eased = this.easing(t);
    this.onUpdate?.(this.from + (this.to - this.from) * eased, t);
  }
}

export interface SpringAnimationOptions extends SpringConfig {
  readonly from: number;
  readonly to: number;
  readonly priority?: MotionPriority;
  readonly onUpdate?: (value: number, velocity: number) => void;
  readonly onComplete?: () => void;
}

/** Frame-driven wrapper around {@link SpringSolver}. */
export class SpringAnimation implements MotionAnimation {
  readonly priority: MotionPriority;
  readonly infinite = false;
  readonly solver: SpringSolver;
  private readonly onUpdate: ((value: number, velocity: number) => void) | undefined;
  private readonly onComplete: (() => void) | undefined;
  private completed = false;

  constructor(options: SpringAnimationOptions) {
    this.solver = new SpringSolver(options.from, options.to, options);
    this.priority = options.priority ?? 'normal';
    this.onUpdate = options.onUpdate;
    this.onComplete = options.onComplete;
    if (this.solver.done) {
      this.completed = true;
      this.onUpdate?.(options.to, 0);
    }
  }

  step(dt: number): boolean {
    if (this.completed) return false;
    const state = this.solver.step(dt);
    this.onUpdate?.(state.value, state.velocity);
    if (state.done) {
      this.completed = true;
      this.onComplete?.();
      return false;
    }
    return true;
  }

  finish(): void {
    if (this.completed) return;
    const state = this.solver.settle();
    this.completed = true;
    this.onUpdate?.(state.value, 0);
    this.onComplete?.();
  }

  cancel(): void {
    this.completed = true;
  }
}

export type TimelineMode = 'parallel' | 'sequence';

export interface TimelineOptions {
  readonly mode?: TimelineMode;
  readonly priority?: MotionPriority;
  readonly onComplete?: () => void;
}

interface Track {
  readonly animation: MotionAnimation;
  started: boolean;
  done: boolean;
}

/**
 * Composite animation. In `sequence` mode each child starts when the previous
 * one finishes; in `parallel` mode all children start on the first frame.
 */
export class Timeline implements MotionAnimation {
  readonly priority: MotionPriority;
  readonly infinite: boolean;
  readonly mode: TimelineMode;
  private readonly tracks: Track[];
  private readonly onComplete: (() => void) | undefined;
  private completed = false;

  constructor(animations: readonly MotionAnimation[], options: TimelineOptions = {}) {
    this.mode = options.mode ?? 'parallel';
    this.priority = options.priority ?? 'normal';
    this.onComplete = options.onComplete;
    this.tracks = animations.map((animation) => ({
      animation,
      started: false,
      done: false,
    }));
    this.infinite = animations.some((animation) => animation.infinite);
    if (this.tracks.length === 0) {
      this.completed = true;
      this.onComplete?.();
    }
  }

  step(dt: number): boolean {
    if (this.completed) return false;
    if (this.mode === 'parallel') {
      let anyActive = false;
      for (const track of this.tracks) {
        if (track.done) continue;
        track.started = true;
        const active = track.animation.step(dt);
        if (!active) track.done = true;
        else anyActive = true;
      }
      if (!anyActive) this.complete();
      return anyActive;
    }

    // Sequence: only the first unfinished track is advanced each frame.
    // When a track finishes, the next one starts on the following frame.
    for (const track of this.tracks) {
      if (track.done) continue;
      const active = track.animation.step(dt);
      if (active) return true;
      track.done = true;
      if (this.tracks.some((candidate) => !candidate.done)) return true;
      break;
    }
    this.complete();
    return false;
  }

  finish(): void {
    if (this.completed) return;
    for (const track of this.tracks) {
      if (!track.done) {
        track.done = true;
        track.animation.finish();
      }
    }
    this.complete();
  }

  cancel(): void {
    if (this.completed) return;
    this.completed = true;
    for (const track of this.tracks) {
      if (!track.done) {
        track.done = true;
        track.animation.cancel();
      }
    }
  }

  private complete(): void {
    if (this.completed) return;
    this.completed = true;
    this.onComplete?.();
  }
}
