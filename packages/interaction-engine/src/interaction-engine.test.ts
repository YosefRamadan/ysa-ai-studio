import { describe, expect, it } from 'vitest';
import { EventBus } from '@ysa/event-engine';
import { createTestPlatform } from '@ysa/platform';
import { INTERACTION_EVENTS, InteractionEngine, TapRecognizer } from './index';
import type { NormalizedPointerInput, TapGesture } from './index';

function setup(options: { tapMaxDurationMs?: number; tapMaxDistancePx?: number } = {}) {
  const harness = createTestPlatform();
  const events = new EventBus();
  const engine = new InteractionEngine({
    platform: harness.platform,
    events,
    tapMaxDurationMs: options.tapMaxDurationMs,
    tapMaxDistancePx: options.tapMaxDistancePx,
  });
  engine.initialize();
  engine.start();
  return { harness, events, engine };
}

describe('InteractionEngine', () => {
  it('normalizes pointer samples from the platform into strict inputs', () => {
    const { harness, events, engine } = setup();
    const seen: NormalizedPointerInput[] = [];
    events.subscribe<NormalizedPointerInput>(INTERACTION_EVENTS.pointerMove, (event) =>
      seen.push(event.payload),
    );

    harness.clock.advance(10);
    harness.pointer.move(120, 80, 'mouse', 3);

    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      source: 'mouse',
      pointerId: 3,
      x: 120,
      y: 80,
      phase: 'move',
      timestamp: 10,
      targetId: null,
    });
    expect(seen[0]?.id).toMatch(/^input-/);
    expect(() => engine.dispose()).not.toThrow();
  });

  it('uses the injected target resolver for semantic targets', () => {
    const harness = createTestPlatform();
    const events = new EventBus();
    const engine = new InteractionEngine({
      platform: harness.platform,
      events,
      resolveTarget: (sample) => (sample.x > 100 ? 'hero-canvas' : null),
    });
    engine.initialize();
    engine.start();
    const seen: NormalizedPointerInput[] = [];
    events.subscribe<NormalizedPointerInput>(INTERACTION_EVENTS.pointerDown, (event) =>
      seen.push(event.payload),
    );
    harness.pointer.down(150, 10);
    harness.pointer.down(50, 10);
    expect(seen.map((input) => input.targetId)).toEqual(['hero-canvas', null]);
  });

  it('recognizes a tap on pointer up within the duration and distance thresholds', () => {
    const { harness, events, engine } = setup();
    const taps: TapGesture[] = [];
    events.subscribe<TapGesture>(INTERACTION_EVENTS.tap, (event) => taps.push(event.payload));

    harness.pointer.down(10, 10);
    harness.clock.advance(120);
    harness.pointer.move(13, 12);
    harness.clock.advance(60);
    harness.pointer.up(12, 11);

    expect(taps).toHaveLength(1);
    expect(taps[0]).toMatchObject({ type: 'tap', x: 12, y: 11, durationMs: 180, source: 'mouse' });
    expect(taps[0]?.id).toMatch(/^gesture-/);
    void engine;
  });

  it('rejects long presses and drags as taps', () => {
    const { harness, events, engine } = setup({ tapMaxDurationMs: 300, tapMaxDistancePx: 8 });
    const taps: TapGesture[] = [];
    events.subscribe<TapGesture>(INTERACTION_EVENTS.tap, (event) => taps.push(event.payload));

    harness.pointer.down(10, 10);
    harness.clock.advance(400);
    harness.pointer.up(10, 10);
    expect(taps).toHaveLength(0);

    harness.pointer.down(10, 10);
    harness.clock.advance(50);
    harness.pointer.move(30, 10);
    harness.pointer.up(30, 10);
    expect(taps).toHaveLength(0);

    harness.pointer.down(10, 10);
    harness.clock.advance(50);
    harness.pointer.up(10, 10);
    expect(taps).toHaveLength(1);
    void engine;
  });

  it('cancels pending gestures on leave and ignores secondary pointers', () => {
    const { harness, events, engine } = setup();
    const taps: TapGesture[] = [];
    events.subscribe<TapGesture>(INTERACTION_EVENTS.tap, (event) => taps.push(event.payload));

    harness.pointer.down(10, 10, 'mouse', 1);
    harness.pointer.leave();
    harness.pointer.up(10, 10, 'mouse', 1);
    expect(taps).toHaveLength(0);

    harness.pointer.down(10, 10, 'touch', 5);
    harness.pointer.up(10, 10, 'touch', 6);
    expect(taps).toHaveLength(0);

    harness.pointer.down(10, 10, 'touch', 5);
    harness.pointer.up(10, 10, 'touch', 5);
    expect(taps).toHaveLength(1);
    void engine;
  });

  it('blocks all normalized events while the input gate is closed', () => {
    const { harness, events, engine } = setup();
    const moves: NormalizedPointerInput[] = [];
    events.subscribe<NormalizedPointerInput>(INTERACTION_EVENTS.pointerMove, (event) =>
      moves.push(event.payload),
    );

    harness.pointer.move(1, 1);
    engine.setBlocked(true);
    harness.pointer.move(2, 2);
    expect(moves).toHaveLength(1);
    expect(engine.isBlocked()).toBe(true);
    engine.setBlocked(false);
    harness.pointer.move(3, 3);
    expect(moves).toHaveLength(2);
  });

  it('publishes pointer leave and stops after dispose', () => {
    const { harness, events, engine } = setup();
    let leaves = 0;
    const moves: NormalizedPointerInput[] = [];
    events.subscribe(INTERACTION_EVENTS.pointerLeave, () => {
      leaves += 1;
    });
    events.subscribe<NormalizedPointerInput>(INTERACTION_EVENTS.pointerMove, (event) =>
      moves.push(event.payload),
    );

    harness.pointer.leave();
    expect(leaves).toBe(1);

    engine.dispose();
    harness.pointer.move(5, 5);
    expect(moves).toHaveLength(0);
  });
});

describe('TapRecognizer', () => {
  it('is a pure state machine that can be driven directly', () => {
    let counter = 0;
    const recognizer = new TapRecognizer({ makeId: () => `g${(counter += 1)}` });
    const base = {
      timestamp: 0,
      source: 'pen' as const,
      pointerId: 1,
      targetId: 'cta',
    };
    expect(
      recognizer.push({ id: '1', phase: 'down', x: 0, y: 0, ...base, timestamp: 100 }),
    ).toBeNull();
    expect(recognizer.push({ id: '2', phase: 'up', x: 2, y: 1, ...base, timestamp: 190 })).toEqual({
      id: 'g1',
      type: 'tap',
      timestamp: 190,
      source: 'pen',
      pointerId: 1,
      x: 2,
      y: 1,
      targetId: 'cta',
      durationMs: 90,
    });
  });
});
