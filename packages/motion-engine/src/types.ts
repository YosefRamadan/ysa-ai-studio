export type MotionPriority = 'critical' | 'high' | 'normal' | 'low' | 'background';

export const MOTION_PRIORITY_ORDER: Readonly<Record<MotionPriority, number>> = Object.freeze({
  critical: 0,
  high: 1,
  normal: 2,
  low: 3,
  background: 4,
});

export type EasingName =
  | 'linear'
  | 'easeOutCubic'
  | 'easeInCubic'
  | 'easeInOutCubic'
  | 'easeOutExpo'
  | 'easeInOutQuint'
  | 'easeOutBack';

export type EasingFn = (t: number) => number;

export const EASINGS: Readonly<Record<EasingName, EasingFn>> = Object.freeze({
  linear: (t) => t,
  easeOutCubic: (t) => 1 - (1 - t) ** 3,
  easeInCubic: (t) => t ** 3,
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  easeOutExpo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  easeInOutQuint: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
  easeOutBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
});

export type Easing = EasingName | EasingFn;

export function resolveEasing(easing: Easing | undefined): EasingFn {
  if (easing === undefined) return EASINGS.easeOutCubic;
  return typeof easing === 'function' ? easing : EASINGS[easing];
}

/** Any unit of work the scheduler can drive frame by frame. */
export interface MotionAnimation {
  readonly priority: MotionPriority;
  /** Infinite animations are disabled outright when reduced motion is active. */
  readonly infinite: boolean;
  /** Advances by `dt` milliseconds. Returns `true` while the animation should keep running. */
  step(dt: number): boolean;
  /** Jumps to the final state (respecting reduced motion). */
  finish(): void;
  /** Stops without applying final state. */
  cancel(): void;
}

export interface MotionFrameStats {
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly activeAnimations: number;
  readonly droppedFrames: number;
  readonly degraded: boolean;
}

export interface MotionSchedulerOptions {
  readonly maxDeltaMs?: number;
  readonly degradedAfterDroppedFrames?: number;
  readonly reducedMotion?: boolean;
}

export interface MotionEventsPort {
  emit(type: string, payload?: unknown): void;
}
