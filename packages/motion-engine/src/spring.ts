export interface SpringConfig {
  readonly stiffness?: number;
  readonly damping?: number;
  readonly mass?: number;
  readonly initialVelocity?: number;
  readonly restDisplacement?: number;
  readonly restVelocity?: number;
}

export interface SpringState {
  readonly value: number;
  readonly velocity: number;
  readonly done: boolean;
}

/**
 * Critically-damped-ish spring generator (RFC-006).
 *
 * Pure, deterministic integrator using semi-implicit Euler with sub-stepping,
 * so results do not depend on the frame rate the browser happens to deliver.
 */
export class SpringSolver {
  readonly from: number;
  readonly to: number;
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  readonly restDisplacement: number;
  readonly restVelocity: number;

  private current: number;
  private velocity: number;
  private settled: boolean;
  private accumulator = 0;

  private static readonly FIXED_STEP_SECONDS = 1 / 240;

  constructor(from: number, to: number, config: SpringConfig = {}) {
    this.from = from;
    this.to = to;
    this.stiffness = config.stiffness ?? 170;
    this.damping = config.damping ?? 26;
    this.mass = config.mass ?? 1;
    this.initialVelocity = config.initialVelocity ?? 0;
    this.restDisplacement = config.restDisplacement ?? 0.001;
    this.restVelocity = config.restVelocity ?? 0.001;
    this.current = from;
    this.velocity = this.initialVelocity;
    this.settled =
      Math.abs(to - from) <= this.restDisplacement && Math.abs(this.velocity) <= this.restVelocity;
  }

  readonly initialVelocity: number;

  get value(): number {
    return this.current;
  }

  get currentVelocity(): number {
    return this.velocity;
  }

  get done(): boolean {
    return this.settled;
  }

  /** Advances the simulation by `dtMs` and returns the new state. */
  step(dtMs: number): SpringState {
    if (this.settled) {
      this.current = this.to;
      this.velocity = 0;
      return { value: this.current, velocity: 0, done: true };
    }
    const totalSeconds = Math.min(Math.max(0, dtMs) / 1000, 0.1);
    // Fixed-timestep accumulator keeps integration identical regardless of
    // the frame cadence the host delivers (16ms, 48ms, 120Hz, ...).
    const step = SpringSolver.FIXED_STEP_SECONDS;
    this.accumulator += totalSeconds;
    while (this.accumulator >= step) {
      const displacement = this.current - this.to;
      const springForce = -this.stiffness * displacement;
      const dampingForce = -this.damping * this.velocity;
      const acceleration = (springForce + dampingForce) / this.mass;
      this.velocity += acceleration * step;
      this.current += this.velocity * step;
      this.accumulator -= step;
    }
    if (
      Math.abs(this.current - this.to) <= this.restDisplacement &&
      Math.abs(this.velocity) <= this.restVelocity
    ) {
      this.settled = true;
      this.current = this.to;
      this.velocity = 0;
    }
    return { value: this.current, velocity: this.velocity, done: this.settled };
  }

  /** Jumps to rest (reduced motion). */
  settle(): SpringState {
    this.settled = true;
    this.current = this.to;
    this.velocity = 0;
    this.accumulator = 0;
    return { value: this.to, velocity: 0, done: true };
  }
}

export const SPRING_PRESETS = Object.freeze({
  /** Cursor follow: quick, slightly under-damped. */
  cursor: Object.freeze({ stiffness: 420, damping: 32, mass: 0.9 }),
  /** UI elements settling into place. */
  ui: Object.freeze({ stiffness: 220, damping: 26, mass: 1 }),
  /** Heavy, cinematic camera feel. */
  cinematic: Object.freeze({ stiffness: 80, damping: 20, mass: 1.4 }),
  /** Snappy magnetism for interactive targets. */
  magnetic: Object.freeze({ stiffness: 300, damping: 24, mass: 0.8 }),
} satisfies Record<string, SpringConfig>);
