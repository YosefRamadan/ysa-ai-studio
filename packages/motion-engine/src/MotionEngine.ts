import type { Platform, Unsubscribe } from '@ysa/platform';
import { SpringAnimation, Timeline, Tween } from './tween';
import type { SpringAnimationOptions, TimelineOptions, TweenOptions } from './tween';
import { MOTION_PRIORITY_ORDER } from './types';
import type {
  MotionAnimation,
  MotionEventsPort,
  MotionFrameStats,
  MotionSchedulerOptions,
} from './types';

export interface MotionEngineOptions extends MotionSchedulerOptions {
  readonly platform: Platform;
  readonly events?: MotionEventsPort;
  readonly onError?: (error: unknown) => void;
}

export interface MotionHandle {
  readonly animation: MotionAnimation;
  cancel(): void;
}

export const MOTION_EVENTS = Object.freeze({
  reducedMotionChanged: 'motion.reducedMotionChanged',
  degraded: 'motion.degraded',
} as const);

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const DEFAULT_MAX_DELTA_MS = 50;
const DEFAULT_DEGRADE_THRESHOLD = 3;
const FPS_WINDOW = 60;
/** A frame interval above this is counted as a dropped frame (~30fps). */
const DROPPED_FRAME_MS = 34;

/**
 * Motion Engine (RFC-006).
 *
 * Owns the single requestAnimationFrame loop of the whole platform:
 *  - registered animations are stepped in priority order
 *  - frame deltas are clamped so background-tab pauses never teleport physics
 *  - the loop stops entirely when nothing is animating or the page is hidden
 *  - sustained dropped frames degrade Low/Background animations
 *  - reduced motion is authoritative: infinite loops are cancelled and finite
 *    animations jump straight to their final state
 */
export class MotionEngine {
  private readonly platform: Platform;
  private readonly events: MotionEventsPort | undefined;
  private readonly onError: ((error: unknown) => void) | undefined;
  private readonly maxDeltaMs: number;
  private readonly degradeThreshold: number;
  private readonly animations = new Set<MotionAnimation>();
  private readonly unsubscribes: Unsubscribe[] = [];
  private readonly reducedListeners = new Set<(reduced: boolean) => void>();

  private running = false;
  private visible = true;
  private handle: number | null = null;
  private lastTimestamp: number | null = null;
  private prevFrameTimestamp: number | null = null;
  private reduced = false;
  private degraded = false;
  private droppedFrames = 0;
  private consecutiveHealthy = 0;
  private recentDeltas: number[] = [];
  private lastFrameTimeMs = 0;
  private initialized = false;

  constructor(options: MotionEngineOptions) {
    this.platform = options.platform;
    this.events = options.events;
    this.onError = options.onError;
    this.maxDeltaMs = options.maxDeltaMs ?? DEFAULT_MAX_DELTA_MS;
    this.degradeThreshold = options.degradedAfterDroppedFrames ?? DEFAULT_DEGRADE_THRESHOLD;
    this.reduced = options.reducedMotion ?? false;
  }

  get reducedMotion(): boolean {
    return this.reduced;
  }

  get activeCount(): number {
    return this.animations.size;
  }

  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.visible = this.platform.visibility.isVisible();
    this.reduced = this.platform.mediaQuery.matches(REDUCED_MOTION_QUERY);
    this.unsubscribes.push(
      this.platform.mediaQuery.subscribe(REDUCED_MOTION_QUERY, (matches) => {
        this.setReducedMotion(matches);
      }),
    );
    this.unsubscribes.push(
      this.platform.visibility.subscribe((visible) => {
        this.visible = visible;
        if (!visible) {
          this.releaseFrame();
          this.lastTimestamp = null;
        } else if (this.running && this.animations.size > 0) {
          this.ensureLoop();
        }
      }),
    );
  }

  start(): void {
    this.running = true;
    if (this.animations.size > 0) this.ensureLoop();
  }

  /** Kernel pause hook. */
  pause(): void {
    this.running = false;
    this.releaseFrame();
    this.lastTimestamp = null;
  }

  /** Kernel resume hook. */
  resume(): void {
    this.running = true;
    if (this.animations.size > 0) this.ensureLoop();
  }

  dispose(): void {
    this.running = false;
    this.releaseFrame();
    for (const unsubscribe of this.unsubscribes) unsubscribe();
    this.unsubscribes.length = 0;
    for (const animation of this.animations) animation.cancel();
    this.animations.clear();
    this.reducedListeners.clear();
    this.initialized = false;
  }

  setReducedMotion(reduced: boolean): void {
    if (reduced === this.reduced) return;
    this.reduced = reduced;
    if (reduced) {
      for (const animation of [...this.animations]) {
        this.animations.delete(animation);
        if (animation.infinite) animation.cancel();
        else animation.finish();
      }
      this.releaseFrame();
      this.lastTimestamp = null;
    } else if (this.running && this.animations.size > 0) {
      this.ensureLoop();
    }
    for (const listener of [...this.reducedListeners]) listener(reduced);
    this.events?.emit(MOTION_EVENTS.reducedMotionChanged, { reducedMotion: reduced });
  }

  /** Subscribe to reduced-motion changes (in-process consumers such as the Cursor and Scene engines). */
  subscribeReducedMotion(listener: (reduced: boolean) => void): () => void {
    this.reducedListeners.add(listener);
    return () => {
      this.reducedListeners.delete(listener);
    };
  }

  schedule(animation: MotionAnimation): MotionHandle {
    if (this.reduced) {
      if (animation.infinite) animation.cancel();
      else animation.finish();
      return { animation, cancel: () => undefined };
    }
    this.animations.add(animation);
    if (this.running && this.visible) this.ensureLoop();
    return {
      animation,
      cancel: () => {
        if (!this.animations.delete(animation)) return;
        animation.cancel();
        // Cancelling the last animation stops the loop immediately.
        if (this.animations.size === 0) {
          this.releaseFrame();
          this.lastTimestamp = null;
          this.prevFrameTimestamp = null;
        }
      },
    };
  }

  tween(options: TweenOptions): MotionHandle {
    return this.schedule(new Tween(options));
  }

  spring(options: SpringAnimationOptions): MotionHandle {
    return this.schedule(new SpringAnimation(options));
  }

  timeline(animations: readonly MotionAnimation[], options?: TimelineOptions): MotionHandle {
    return this.schedule(new Timeline(animations, options));
  }

  stats(): MotionFrameStats {
    const averageFrame =
      this.recentDeltas.length === 0
        ? 0
        : this.recentDeltas.reduce((sum, delta) => sum + delta, 0) / this.recentDeltas.length;
    return {
      fps: averageFrame > 0 ? Math.round(1000 / averageFrame) : 0,
      frameTimeMs: this.lastFrameTimeMs,
      activeAnimations: this.animations.size,
      droppedFrames: this.droppedFrames,
      degraded: this.degraded,
    };
  }

  private ensureLoop(): void {
    if (this.handle !== null || !this.running || !this.visible) return;
    this.lastTimestamp = this.platform.raf.now();
    this.handle = this.platform.raf.request((timestamp) => this.onFrame(timestamp));
  }

  private releaseFrame(): void {
    if (this.handle !== null) {
      this.platform.raf.cancel(this.handle);
      this.handle = null;
    }
  }

  private onFrame(timestamp: number): void {
    this.handle = null;
    if (!this.running || !this.visible) return;

    if (this.prevFrameTimestamp !== null) {
      const interval = timestamp - this.prevFrameTimestamp;
      this.recentDeltas.push(interval);
      if (this.recentDeltas.length > FPS_WINDOW) this.recentDeltas.shift();
      this.lastFrameTimeMs = interval;
      this.trackHealth(interval);
    }
    this.prevFrameTimestamp = timestamp;

    const rawDelta = this.lastTimestamp === null ? 0 : timestamp - this.lastTimestamp;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDelta, 0), this.maxDeltaMs);

    const ordered = [...this.animations].sort(
      (a, b) => MOTION_PRIORITY_ORDER[a.priority] - MOTION_PRIORITY_ORDER[b.priority],
    );

    for (const animation of ordered) {
      if (!this.animations.has(animation)) continue;
      if (this.degraded && (animation.priority === 'low' || animation.priority === 'background')) {
        continue;
      }
      let active: boolean;
      try {
        active = animation.step(dt);
      } catch (error) {
        this.animations.delete(animation);
        this.onError?.(error);
        continue;
      }
      if (!active) this.animations.delete(animation);
    }

    if (this.animations.size > 0) {
      this.handle = this.platform.raf.request((next) => this.onFrame(next));
    } else {
      this.lastTimestamp = null;
      this.prevFrameTimestamp = null;
    }
  }

  private trackHealth(interval: number): void {
    // Only count intervals that represent real frames (ignore multi-second pauses).
    if (interval > 0 && interval > DROPPED_FRAME_MS && interval < 500) {
      this.droppedFrames += 1;
      this.consecutiveHealthy = 0;
      if (!this.degraded && this.droppedFrames >= this.degradeThreshold) {
        this.degraded = true;
        this.events?.emit(MOTION_EVENTS.degraded, {
          degraded: true,
          droppedFrames: this.droppedFrames,
        });
      }
    } else if (interval > 0 && interval <= 20) {
      this.consecutiveHealthy += 1;
      if (this.degraded && this.consecutiveHealthy >= FPS_WINDOW) {
        this.degraded = false;
        this.events?.emit(MOTION_EVENTS.degraded, {
          degraded: false,
          droppedFrames: this.droppedFrames,
        });
      }
    }
  }
}
