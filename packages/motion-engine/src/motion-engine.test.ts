import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@ysa/event-engine';
import { createTestPlatform } from '@ysa/platform';
import {
  MOTION_EVENTS,
  MotionEngine,
  SPRING_PRESETS,
  SpringAnimation,
  SpringSolver,
  Timeline,
  Tween,
} from './index';
import type { MotionAnimation } from './index';

function setup(options: { reducedMotion?: boolean; maxDeltaMs?: number } = {}) {
  const harness = createTestPlatform({ reducedMotion: options.reducedMotion });
  const events = new EventBus();
  const engine = new MotionEngine({
    platform: harness.platform,
    events,
    ...(options.maxDeltaMs !== undefined ? { maxDeltaMs: options.maxDeltaMs } : {}),
  });
  engine.initialize();
  engine.start();
  return { harness, events, engine };
}

function infiniteAnimation(priority: MotionAnimation['priority'] = 'normal') {
  let cancelled = false;
  let steps = 0;
  const animation: MotionAnimation = {
    priority,
    infinite: true,
    step: () => {
      steps += 1;
      return true;
    },
    finish: () => undefined,
    cancel: () => {
      cancelled = true;
    },
  };
  return {
    animation,
    get cancelled() {
      return cancelled;
    },
    get steps() {
      return steps;
    },
  };
}

describe('Tween', () => {
  it('applies its initial value synchronously and interpolates with easing', () => {
    const values: number[] = [];
    const completed = vi.fn();
    const tween = new Tween({
      from: 10,
      to: 20,
      durationMs: 100,
      easing: 'linear',
      onUpdate: (value) => values.push(value),
      onComplete: completed,
    });

    expect(values).toEqual([10]);
    expect(tween.step(50)).toBe(true);
    expect(values.at(-1)).toBe(15);
    expect(tween.step(50)).toBe(false);
    expect(values.at(-1)).toBe(20);
    expect(completed).toHaveBeenCalledTimes(1);
  });

  it('waits for its delay before starting and snaps to the end on finish()', () => {
    const values: number[] = [];
    const tween = new Tween({
      from: 0,
      to: 100,
      durationMs: 100,
      delayMs: 50,
      easing: 'linear',
      onUpdate: (value) => values.push(value),
    });
    tween.step(25);
    expect(values.at(-1)).toBe(0);
    tween.step(25);
    expect(values.at(-1)).toBe(0);
    tween.step(50);
    expect(values.at(-1)).toBe(50);
    tween.finish();
    expect(values.at(-1)).toBe(100);
  });

  it('respects named and custom easing curves', () => {
    const tween = new Tween({ from: 0, to: 1, durationMs: 100, easing: (t) => t * t });
    tween.step(50);
    expect(tween.value).toBeCloseTo(0.25);
  });
});

describe('SpringSolver', () => {
  it('converges to its target and reports done', () => {
    const solver = new SpringSolver(0, 100, SPRING_PRESETS.ui);
    let state = solver.step(16);
    for (let i = 0; i < 300 && !state.done; i += 1) state = solver.step(16);
    expect(state.done).toBe(true);
    expect(state.value).toBe(100);
    expect(state.velocity).toBe(0);
  });

  it('is frame-rate independent (fixed sub-stepping)', () => {
    const fine = new SpringSolver(0, 1, { stiffness: 200, damping: 20 });
    const coarse = new SpringSolver(0, 1, { stiffness: 200, damping: 20 });
    for (let i = 0; i < 6; i += 1) fine.step(16);
    for (let i = 0; i < 2; i += 1) coarse.step(48);
    expect(fine.value).toBeCloseTo(coarse.value, 6);
  });

  it('settles immediately via settle()', () => {
    const solver = new SpringSolver(0, 42);
    expect(solver.settle()).toEqual({ value: 42, velocity: 0, done: true });
    expect(solver.done).toBe(true);
  });
});

describe('Timeline', () => {
  it('runs children in parallel and completes when all are done', () => {
    const values: string[] = [];
    const timeline = new Timeline(
      [
        new Tween({
          from: 0,
          to: 1,
          durationMs: 100,
          easing: 'linear',
          onUpdate: (v) => values.push(`a:${v}`),
        }),
        new Tween({
          from: 0,
          to: 1,
          durationMs: 200,
          easing: 'linear',
          onUpdate: (v) => values.push(`b:${v}`),
        }),
      ],
      { onComplete: () => values.push('done') },
    );
    expect(values.slice(0, 2)).toEqual(['a:0', 'b:0']);
    expect(timeline.step(100)).toBe(true);
    expect(values).toContain('a:1');
    expect(values).toContain('b:0.5');
    expect(timeline.step(100)).toBe(false);
    expect(values.at(-1)).toBe('done');
  });

  it('runs children sequentially', () => {
    const order: string[] = [];
    const make = (name: string): MotionAnimation =>
      new Tween({
        from: 0,
        to: 1,
        durationMs: 100,
        easing: 'linear',
        onComplete: () => order.push(name),
      });
    const timeline = new Timeline([make('first'), make('second')], { mode: 'sequence' });
    expect(timeline.step(60)).toBe(true);
    expect(order).toEqual([]);
    // The first child finishes here; the second starts on the next frame.
    expect(timeline.step(40)).toBe(true);
    expect(order).toEqual(['first']);
    expect(timeline.step(100)).toBe(false);
    expect(order).toEqual(['first', 'second']);
  });

  it('finish() propagates to every unfinished child', () => {
    const completed = vi.fn();
    const timeline = new Timeline(
      [
        new Tween({ from: 0, to: 1, durationMs: 100, onComplete: completed }),
        new Tween({ from: 0, to: 1, durationMs: 100, onComplete: completed }),
      ],
      { onComplete: completed },
    );
    timeline.finish();
    expect(completed).toHaveBeenCalledTimes(3);
  });
});

describe('MotionEngine', () => {
  it('drives animations from a single requestAnimationFrame loop', () => {
    const { harness, engine } = setup();
    const first: number[] = [];
    const second: number[] = [];
    engine.tween({
      from: 0,
      to: 100,
      durationMs: 100,
      easing: 'linear',
      onUpdate: (v) => first.push(v),
    });
    engine.tween({
      from: 0,
      to: 100,
      durationMs: 100,
      easing: 'linear',
      onUpdate: (v) => second.push(v),
    });

    expect(harness.clock.pendingFrames()).toBe(1);

    harness.clock.advance(50);
    expect(first.at(-1)).toBe(50);
    expect(second.at(-1)).toBe(50);
    expect(harness.clock.pendingFrames()).toBe(1);

    harness.clock.advance(50);
    expect(first.at(-1)).toBe(100);
    expect(engine.activeCount).toBe(0);
    expect(harness.clock.pendingFrames()).toBe(0);
  });

  it('clamps frame deltas so background pauses never teleport physics', () => {
    const { harness, engine } = setup({ maxDeltaMs: 50 });
    const values: number[] = [];
    engine.tween({
      from: 0,
      to: 1000,
      durationMs: 1000,
      easing: 'linear',
      onUpdate: (v) => values.push(v),
    });
    harness.clock.advance(2000);
    expect(values.at(-1)).toBe(50);
  });

  it('steps animations in priority order and isolates errors', () => {
    const { harness, engine } = setup();
    const log: string[] = [];
    const onError = vi.fn();
    const failing: MotionAnimation = {
      priority: 'critical',
      infinite: false,
      step: () => {
        log.push('critical:throw');
        throw new Error('broken animation');
      },
      finish: () => undefined,
      cancel: () => undefined,
    };
    engine.schedule(failing);
    engine.tween({
      from: 0,
      to: 1,
      durationMs: 100,
      priority: 'background',
      onUpdate: () => log.push('background'),
    });
    engine.tween({
      from: 0,
      to: 1,
      durationMs: 100,
      priority: 'high',
      onUpdate: () => log.push('high'),
    });
    // Tweens emit their starting frame synchronously on construction.
    log.length = 0;
    harness.clock.advance(16);
    expect(log).toEqual(['critical:throw', 'high', 'background']);
    expect(engine.activeCount).toBe(2);
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports and removes animations that throw', () => {
    const harness = createTestPlatform();
    const errors: unknown[] = [];
    const engine = new MotionEngine({ platform: harness.platform, onError: (e) => errors.push(e) });
    engine.initialize();
    engine.start();
    const healthy = vi.fn();
    engine.schedule({
      priority: 'normal',
      infinite: false,
      step: () => {
        throw new Error('boom');
      },
      finish: () => undefined,
      cancel: () => undefined,
    });
    engine.tween({ from: 0, to: 1, durationMs: 100, onUpdate: healthy });
    harness.clock.advance(16);
    expect(errors).toHaveLength(1);
    expect(healthy).toHaveBeenCalled();
    expect(engine.activeCount).toBe(1);
  });

  it('pauses the loop while the page is hidden and resumes without a delta spike', () => {
    const { harness, engine } = setup();
    const values: number[] = [];
    engine.tween({
      from: 0,
      to: 100,
      durationMs: 100,
      easing: 'linear',
      onUpdate: (v) => values.push(v),
    });
    harness.clock.advance(50);
    expect(values.at(-1)).toBe(50);

    harness.visibility.set(false);
    expect(harness.clock.pendingFrames()).toBe(0);
    harness.clock.advance(5000);
    expect(values.at(-1)).toBe(50);

    harness.visibility.set(true);
    expect(harness.clock.pendingFrames()).toBe(1);
    harness.clock.advance(50);
    expect(values.at(-1)).toBe(100);
  });

  it('treats reduced motion as authoritative for active and future animations', () => {
    const { harness, events, engine } = setup();
    const changed: Array<{ reducedMotion: boolean }> = [];
    events.subscribe<{ reducedMotion: boolean }>(MOTION_EVENTS.reducedMotionChanged, (event) =>
      changed.push(event.payload),
    );

    const loop = infiniteAnimation();
    engine.schedule(loop.animation);
    const values: number[] = [];
    engine.tween({
      from: 0,
      to: 100,
      durationMs: 500,
      easing: 'linear',
      onUpdate: (v) => values.push(v),
    });
    harness.clock.advance(50);
    harness.clock.advance(50);
    expect(values.at(-1)).toBe(20);

    harness.media.set('(prefers-reduced-motion: reduce)', true);
    expect(engine.reducedMotion).toBe(true);
    expect(values.at(-1)).toBe(100);
    expect(loop.cancelled).toBe(true);
    expect(engine.activeCount).toBe(0);
    expect(changed.at(-1)).toEqual({ reducedMotion: true });
    expect(harness.clock.pendingFrames()).toBe(0);

    // Future animations finish immediately and never start a loop.
    const immediate = vi.fn();
    engine.tween({ from: 0, to: 10, durationMs: 500, onUpdate: immediate });
    expect(immediate).toHaveBeenLastCalledWith(10, 1);
    expect(harness.clock.pendingFrames()).toBe(0);

    const futureLoop = infiniteAnimation();
    engine.schedule(futureLoop.animation);
    expect(futureLoop.cancelled).toBe(true);
    expect(engine.activeCount).toBe(0);
  });

  it('degrades low priority animations after sustained dropped frames', () => {
    const { harness, events, engine } = setup();
    const degradedEvents: Array<{ degraded: boolean }> = [];
    events.subscribe<{ degraded: boolean }>(MOTION_EVENTS.degraded, (event) =>
      degradedEvents.push(event.payload),
    );
    const critical = vi.fn();
    const background = vi.fn();
    engine.tween({ from: 0, to: 100, durationMs: 500, priority: 'critical', onUpdate: critical });
    engine.tween({
      from: 0,
      to: 100,
      durationMs: 500,
      priority: 'background',
      onUpdate: background,
    });

    harness.clock.advance(16);
    harness.clock.advance(40);
    harness.clock.advance(40);
    const backgroundCallsBefore = background.mock.calls.length;
    harness.clock.advance(40);
    harness.clock.advance(40);

    expect(degradedEvents[0]).toEqual({ degraded: true, droppedFrames: 3 });
    expect(background.mock.calls.length).toBe(backgroundCallsBefore);
    expect(critical.mock.calls.length).toBeGreaterThan(0);
    expect(engine.stats().degraded).toBe(true);
    expect(engine.stats().droppedFrames).toBeGreaterThanOrEqual(3);
  });

  it('pauses on kernel suspend and resumes on resume', () => {
    const { harness, engine } = setup();
    const values: number[] = [];
    engine.tween({
      from: 0,
      to: 100,
      durationMs: 100,
      easing: 'linear',
      onUpdate: (v) => values.push(v),
    });
    engine.pause();
    expect(harness.clock.pendingFrames()).toBe(0);
    harness.clock.advance(100);
    expect(values.at(-1)).toBe(0);
    engine.resume();
    harness.clock.advance(50);
    expect(values.at(-1)).toBe(50);
    harness.clock.advance(50);
    expect(values.at(-1)).toBe(100);
  });

  it('cleans up on dispose', () => {
    const { harness, engine } = setup();
    const loop = infiniteAnimation();
    engine.schedule(loop.animation);
    engine.dispose();
    harness.clock.advance(16);
    expect(loop.steps).toBe(0);
    expect(loop.cancelled).toBe(true);
    expect(engine.activeCount).toBe(0);
    expect(harness.clock.pendingFrames()).toBe(0);
  });

  it('drives spring animations and reports frame statistics', () => {
    const { harness, engine } = setup();
    const values: number[] = [];
    engine.spring({
      from: 0,
      to: 1,
      ...SPRING_PRESETS.ui,
      onUpdate: (value) => values.push(value),
    });
    for (let i = 0; i < 120; i += 1) harness.clock.advance(16);
    expect(values.at(-1)).toBe(1);
    expect(engine.activeCount).toBe(0);
    const stats = engine.stats();
    expect(stats.fps).toBeGreaterThan(50);
    expect(stats.frameTimeMs).toBe(16);
  });

  it('exposes SpringAnimation as a schedulable animation', () => {
    const updates: number[] = [];
    const animation = new SpringAnimation({
      from: 0,
      to: 10,
      stiffness: 300,
      damping: 30,
      onUpdate: (value) => updates.push(value),
    });
    while (animation.step(16)) {
      // run to rest
    }
    expect(updates.at(-1)).toBe(10);
  });
});
