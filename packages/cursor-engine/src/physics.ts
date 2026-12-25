export interface FollowSpringConfig {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  readonly initial: number;
  readonly maxDeltaMs?: number;
}

/**
 * Retargetable, frame-rate independent spring used by the cursor ring.
 * Fixed 240Hz sub-stepping with an accumulator makes the motion identical
 * whether frames arrive at 60, 120 or an irregular cadence.
 */
export class FollowSpring {
  private readonly stiffness: number;
  private readonly damping: number;
  private readonly mass: number;
  private readonly maxDeltaMs: number;

  private current: number;
  private velocity = 0;
  private accumulator = 0;

  private static readonly FIXED_STEP_SECONDS = 1 / 240;

  constructor(config: FollowSpringConfig) {
    this.stiffness = config.stiffness;
    this.damping = config.damping;
    this.mass = config.mass;
    this.current = config.initial;
    this.maxDeltaMs = config.maxDeltaMs ?? 50;
  }

  get position(): number {
    return this.current;
  }

  get currentVelocity(): number {
    return this.velocity;
  }

  step(target: number, dtMs: number): number {
    const step = FollowSpring.FIXED_STEP_SECONDS;
    this.accumulator += Math.min(Math.max(dtMs, 0), this.maxDeltaMs) / 1000;
    while (this.accumulator >= step) {
      const displacement = this.current - target;
      const force = -this.stiffness * displacement - this.damping * this.velocity;
      const acceleration = force / this.mass;
      this.velocity += acceleration * step;
      this.current += this.velocity * step;
      this.accumulator -= step;
    }
    return this.current;
  }

  snap(value: number): void {
    this.current = value;
    this.velocity = 0;
    this.accumulator = 0;
  }
}

export const CURSOR_PHYSICS = Object.freeze({
  ring: Object.freeze({ stiffness: 210, damping: 24, mass: 1 }),
});
