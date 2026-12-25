import { describe, expect, it } from 'vitest';
import { EventBus } from '@ysa/event-engine';
import { InteractionEngine } from '@ysa/interaction-engine';
import { MotionEngine } from '@ysa/motion-engine';
import { createTestPlatform } from '@ysa/platform';
import { CURSOR_EVENTS, CursorEngine, FollowSpring, MagneticField } from './index';
import type { CursorEngineOptions, CursorSnapshot } from './index';

function setup(platformOptions: { finePointer?: boolean; reducedMotion?: boolean } = {}) {
  const harness = createTestPlatform(platformOptions);
  const events = new EventBus();
  const motion = new MotionEngine({ platform: harness.platform, events });
  motion.initialize();
  motion.start();
  const interaction = new InteractionEngine({ platform: harness.platform, events });
  interaction.initialize();
  interaction.start();
  const cursor = new CursorEngine({ platform: harness.platform, events, motion });
  cursor.initialize();
  cursor.start();
  return { harness, events, motion, interaction, cursor };
}

const RECT = { left: 100, top: 100, width: 100, height: 40 };

describe('MagneticField', () => {
  it('evaluates hover, pull and falloff inside and around a target', () => {
    const field = new MagneticField();
    field.add({ id: 'cta', getRect: () => RECT, radius: 50, strength: 0.5 });

    const inside = field.evaluate(110, 120);
    expect(inside.hovered).toBe(true);
    expect(inside.targetId).toBe('cta');
    // center is (150, 120); pull is 0.5 toward center on the x axis
    expect(inside.x).toBeCloseTo(130);
    expect(inside.y).toBeCloseTo(120);
    expect(inside.hoverScale).toBe(1.55);

    const near = field.evaluate(240, 120);
    expect(near.targetId).toBe('cta');
    expect(near.hovered).toBe(false);
    expect(near.x).toBeLessThan(240);
    expect(near.x).toBeGreaterThan(230);

    const far = field.evaluate(400, 400);
    expect(far).toEqual({
      targetId: null,
      role: null,
      hovered: false,
      x: 400,
      y: 400,
      hoverScale: 1,
    });
  });

  it('applies role presets and prefers an element under the pointer over a containing zone', () => {
    const field = new MagneticField();
    field.add({
      id: 'copy-text',
      getRect: () => ({ left: 0, top: 0, width: 600, height: 400 }),
      radius: 0,
      strength: 0,
      role: 'text',
    });
    field.add({
      id: 'learn-more',
      getRect: () => ({ left: 100, top: 100, width: 120, height: 40 }),
      radius: 0,
      strength: 0,
      role: 'link',
    });

    const overText = field.evaluate(50, 300);
    expect(overText).toMatchObject({ targetId: 'copy-text', role: 'text', hovered: true });
    expect(overText.hoverScale).toBe(0.55);
    // Role-only zones never pull the ring.
    expect(overText.x).toBe(50);
    expect(overText.y).toBe(300);

    // Inside the nested link, the link wins even though the text zone has a higher
    // "inside" base too.
    const overLink = field.evaluate(150, 120);
    expect(overLink).toMatchObject({ targetId: 'learn-more', role: 'link', hovered: true });
    expect(overLink.hoverScale).toBe(1.35);

    // A magnetic CTA halo reaching into the text zone does not steal focus from
    // the element under the pointer, but a magnetic CTA under the pointer wins.
    field.add({
      id: 'cta',
      getRect: () => ({ left: 300, top: 300, width: 80, height: 40 }),
      radius: 60,
      strength: 0.2,
      role: 'cta',
    });
    expect(field.evaluate(390, 320)).toMatchObject({ targetId: 'copy-text', hovered: true });
    expect(field.evaluate(320, 310)).toMatchObject({ targetId: 'cta', role: 'cta', hovered: true });
  });

  it('respects priority when magnetic zones overlap', () => {
    const field = new MagneticField();
    field.add({ id: 'card', getRect: () => RECT, radius: 80, strength: 0.1, priority: 0 });
    field.add({
      id: 'button',
      getRect: () => ({ left: 110, top: 110, width: 40, height: 20 }),
      radius: 30,
      strength: 0.3,
      priority: 5,
    });
    expect(field.evaluate(120, 120).targetId).toBe('button');
  });

  it('caches rects and only refreshes on request', () => {
    let rect = { left: 0, top: 0, width: 50, height: 50 };
    const field = new MagneticField();
    const remove = field.add({ id: 'moving', getRect: () => rect, radius: 10, strength: 0 });

    expect(field.evaluate(100, 25).targetId).toBeNull();
    rect = { left: 90, top: 0, width: 50, height: 50 };
    expect(field.evaluate(100, 25).targetId).toBeNull();
    field.refresh('moving');
    expect(field.evaluate(100, 25).hovered).toBe(true);
    field.refresh();
    expect(field.size()).toBe(1);
    remove();
    expect(field.size()).toBe(0);
  });

  it('rejects duplicate target ids and supports removal', () => {
    const field = new MagneticField();
    field.add({ id: 'a', getRect: () => RECT });
    expect(() => field.add({ id: 'a', getRect: () => RECT })).toThrow(/already registered/);
    field.remove('a');
    expect(() => field.add({ id: 'a', getRect: () => RECT })).not.toThrow();
  });
});

describe('FollowSpring', () => {
  it('is frame-rate independent', () => {
    const fine = new FollowSpring({ stiffness: 210, damping: 24, mass: 1, initial: 0 });
    const coarse = new FollowSpring({ stiffness: 210, damping: 24, mass: 1, initial: 0 });
    for (let i = 0; i < 6; i += 1) fine.step(100, 16);
    for (let i = 0; i < 2; i += 1) coarse.step(100, 48);
    expect(fine.position).toBeCloseTo(coarse.position, 6);
  });

  it('converges to the target and snaps on demand', () => {
    const spring = new FollowSpring({ stiffness: 210, damping: 24, mass: 1, initial: 0 });
    for (let i = 0; i < 200; i += 1) spring.step(50, 16);
    expect(spring.position).toBeCloseTo(50, 2);
    spring.snap(10);
    expect(spring.position).toBe(10);
    expect(spring.currentVelocity).toBe(0);
  });
});

describe('CursorEngine', () => {
  it('stays disabled on coarse pointers and never hides the native cursor', () => {
    const { harness, cursor } = setup({ finePointer: false });
    expect(cursor.isEnabled()).toBe(false);
    harness.pointer.move(100, 100);
    harness.clock.advance(16);
    expect(cursor.getState()).toBe('idle');
    expect(harness.dom.attributes.get('data-cursor') ?? null).toBeNull();
    expect(harness.clock.pendingFrames()).toBe(0);
  });

  it('tracks pointer movement with zero-lag dot, smooth ring and a single loop', () => {
    const { harness, cursor } = setup();
    const snapshots: CursorSnapshot[] = [];
    cursor.subscribe((snapshot) => snapshots.push({ ...snapshot }));

    expect(cursor.isEnabled()).toBe(true);
    harness.pointer.move(200, 150);
    expect(cursor.getState()).toBe('moving');
    expect(cursor.getSnapshot().visible).toBe(true);
    expect(cursor.getSnapshot().pointerX).toBe(200);
    expect(harness.dom.attributes.get('data-cursor')).toBe('custom');
    expect(harness.clock.pendingFrames()).toBe(1);

    harness.clock.advance(16);
    harness.pointer.move(300, 150);
    // The dot has zero lag — the snapshot is updated synchronously on input.
    expect(cursor.getSnapshot().pointerX).toBe(300);
    harness.clock.advance(16);
    expect(cursor.getSnapshot().pointerX).toBe(300);
    expect(cursor.getSnapshot().ringX).toBeGreaterThan(200);
    expect(cursor.getSnapshot().ringX).toBeLessThan(300);
    expect(harness.clock.pendingFrames()).toBe(1);
    expect(snapshots.length).toBeGreaterThan(2);
  });

  it('handles pressed state, magnetic hover and pointer leave', () => {
    const { harness, cursor } = setup();
    cursor.registerMagneticTarget({ id: 'cta', getRect: () => RECT, radius: 40, strength: 0.4 });

    harness.pointer.move(120, 120);
    harness.clock.advance(16);
    expect(cursor.getState()).toBe('hover');
    expect(cursor.getSnapshot().targetId).toBe('cta');
    expect(cursor.getSnapshot().ringScale).toBeGreaterThan(1);

    // Ring is pulled toward the target center (150, 120) while the dot stays on the pointer.
    for (let i = 0; i < 90; i += 1) harness.clock.advance(16);
    expect(cursor.getSnapshot().ringX).toBeGreaterThan(126);
    expect(cursor.getSnapshot().ringX).toBeLessThan(150);
    expect(Math.round(cursor.getSnapshot().pointerX)).toBe(120);

    harness.pointer.down(120, 120);
    expect(cursor.getState()).toBe('pressed');
    harness.pointer.up(120, 120);
    expect(cursor.getState()).toBe('hover');

    harness.pointer.leave();
    expect(cursor.getState()).toBe('hidden');
    expect(cursor.getSnapshot().visible).toBe(false);
    expect(harness.dom.attributes.get('data-cursor') ?? null).toBeNull();
    expect(harness.clock.pendingFrames()).toBe(0);

    // Re-entry restarts the loop from the new pointer position.
    harness.pointer.move(500, 300);
    expect(cursor.getState()).toBe('moving');
    expect(cursor.getSnapshot().ringX).toBe(500);
    expect(harness.clock.pendingFrames()).toBe(1);
  });

  it('mirrors the hovered target role to the root for stateful cursor styling', () => {
    const { harness, cursor } = setup();
    cursor.registerMagneticTarget({
      id: 'cta',
      getRect: () => ({ left: 100, top: 100, width: 100, height: 40 }),
      radius: 0,
      strength: 0,
      role: 'cta',
    });
    cursor.registerMagneticTarget({
      id: 'zone-text',
      getRect: () => ({ left: 300, top: 100, width: 200, height: 60 }),
      radius: 0,
      strength: 0,
      role: 'text',
    });

    harness.pointer.move(320, 120);
    harness.clock.advance(16);
    expect(cursor.getSnapshot().role).toBe('text');
    expect(cursor.getState()).toBe('hover');
    expect(harness.dom.attributes.get('data-cursor-role')).toBe('text');

    harness.pointer.move(150, 120);
    harness.clock.advance(16);
    expect(cursor.getSnapshot().role).toBe('cta');
    expect(harness.dom.attributes.get('data-cursor-role')).toBe('cta');

    // A magnetic halo without being inside the target never changes the role.
    harness.pointer.move(260, 120);
    harness.clock.advance(16);
    expect(cursor.getSnapshot().role).toBeNull();
    expect(harness.dom.attributes.get('data-cursor-role') ?? null).toBeNull();

    harness.pointer.move(320, 120);
    harness.clock.advance(16);
    expect(harness.dom.attributes.get('data-cursor-role')).toBe('text');
    harness.pointer.leave();
    expect(harness.dom.attributes.get('data-cursor-role') ?? null).toBeNull();
    expect(cursor.getSnapshot().role).toBeNull();
  });

  it('disables itself under reduced motion and re-enables when the preference clears', () => {
    const { harness, cursor, events } = setup();
    const states: Array<{ state: string }> = [];
    events.subscribe<{ state: string }>(CURSOR_EVENTS.stateChanged, (event) =>
      states.push(event.payload),
    );

    harness.pointer.move(100, 100, 'mouse', 1);
    harness.clock.advance(16);
    expect(cursor.isEnabled()).toBe(true);

    harness.media.set('(prefers-reduced-motion: reduce)', true);
    expect(cursor.isEnabled()).toBe(false);
    expect(harness.dom.attributes.get('data-cursor') ?? null).toBeNull();
    expect(harness.clock.pendingFrames()).toBe(0);
    expect(states.length).toBeGreaterThan(0);

    harness.media.set('(prefers-reduced-motion: reduce)', false);
    expect(cursor.isEnabled()).toBe(true);
    harness.pointer.move(140, 110, 'mouse', 1);
    harness.clock.advance(16);
    expect(cursor.getState()).toBe('moving');
  });

  it('unregisters magnetic targets and reports diagnostics', () => {
    const { harness, cursor } = setup();
    const remove = cursor.registerMagneticTarget({ id: 'card', getRect: () => RECT });
    expect(cursor.diagnostics().magneticTargets).toBe(1);
    harness.pointer.move(110, 110);
    harness.clock.advance(16);
    expect(cursor.diagnostics().targetId).toBe('card');
    remove();
    harness.clock.advance(16);
    expect(cursor.getSnapshot().targetId).toBeNull();
    expect(cursor.diagnostics().magneticTargets).toBe(0);
    const diagnostics = cursor.diagnostics();
    expect(diagnostics.enabled).toBe(true);
    expect(diagnostics.visible).toBe(true);
  });

  it('suspends on pause and disposes cleanly', () => {
    const { harness, cursor, motion, interaction } = setup();
    harness.pointer.move(100, 100);
    expect(harness.clock.pendingFrames()).toBe(1);

    cursor.pause();
    expect(harness.clock.pendingFrames()).toBe(0);
    cursor.resume();
    expect(harness.clock.pendingFrames()).toBe(1);

    cursor.dispose();
    expect(cursor.getState()).toBe('disposed');
    expect(cursor.isEnabled()).toBe(false);
    expect(harness.dom.attributes.get('data-cursor') ?? null).toBeNull();
    expect(harness.clock.pendingFrames()).toBe(0);
    // Late interactions after dispose are ignored.
    harness.pointer.move(10, 10);
    expect(cursor.getState()).toBe('disposed');
    void motion;
    void interaction;
  });

  it('refreshes cached rects after layout changes', () => {
    const { harness, cursor } = setup();
    let rect = { left: 0, top: 0, width: 20, height: 20 };
    cursor.registerMagneticTarget({ id: 'dynamic', getRect: () => rect, radius: 20 });
    harness.pointer.move(200, 200);
    harness.clock.advance(16);
    expect(cursor.getSnapshot().targetId).toBeNull();

    rect = { left: 180, top: 190, width: 60, height: 40 };
    cursor.refreshTargets();
    harness.clock.advance(16);
    expect(cursor.getSnapshot().targetId).toBe('dynamic');
    expect(cursor.getState()).toBe('hover');
  });
});

// Compile-time guard: options type stays exported for the integration layer.
export type _CursorOptions = CursorEngineOptions;
