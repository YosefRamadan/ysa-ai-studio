// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPlatform } from '@ysa/platform';
import { bootAppRuntime } from '@ysa/react-integration';
import type { AppRuntime } from '@ysa/react-integration';
import { BOOT_EVENTS } from './bootEvents';
import {
  REVEAL_ARMED_CLASS,
  REVEAL_VISIBLE_CLASS,
  createRevealController,
  createStaticMagneticBinder,
} from './staticBindings';

const runtimes: AppRuntime[] = [];

afterEach(async () => {
  for (const runtime of runtimes.splice(0)) await runtime.kernel.shutdown();
  vi.useRealTimers();
});

describe('createStaticMagneticBinder', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('registers static [data-magnetic] elements with parsed attributes and unregisters detached ones', async () => {
    document.body.innerHTML = `
      <a id="cta" href="#contact" data-magnetic data-magnetic-radius="30" data-magnetic-strength="0.2" data-magnetic-hover-scale="1.8">Start</a>
      <span data-magnetic data-magnetic-priority="2">Badge</span>
      <span>Not magnetic</span>
    `;
    const harness = createTestPlatform();
    const { runtime } = await bootAppRuntime({ platform: harness.platform });
    runtimes.push(runtime);
    const cursor = runtime.engines.cursor;
    expect(cursor).not.toBeNull();

    const binder = createStaticMagneticBinder(runtime);
    binder.sync();
    expect(binder.size).toBe(2);
    expect(cursor?.diagnostics().magneticTargets).toBe(2);

    // Syncing twice is idempotent.
    binder.sync();
    expect(cursor?.diagnostics().magneticTargets).toBe(2);

    // Removing an element and syncing unregisters it.
    document.querySelector('#cta')?.remove();
    binder.sync();
    expect(binder.size).toBe(1);
    expect(cursor?.diagnostics().magneticTargets).toBe(1);

    binder.dispose();
    expect(cursor?.diagnostics().magneticTargets).toBe(0);
  });

  it('binds [data-cursor-role] zones without magnetism and exposes roles on magnetic targets', async () => {
    document.body.innerHTML = `
      <a id="cta" href="#contact" data-magnetic data-cursor-role="cta" data-magnetic-radius="26">Start</a>
      <p id="copy" data-cursor-role="text">Readable paragraph</p>
      <a id="mail" href="mailto:hello@ysastudio.example" data-cursor-role="link">Mail</a>
      <span data-cursor-role="unknown">Ignored role value</span>
    `;
    const harness = createTestPlatform();
    const { runtime } = await bootAppRuntime({ platform: harness.platform });
    runtimes.push(runtime);

    const binder = createStaticMagneticBinder(runtime);
    binder.sync();
    // cta + text zone + link zone + unknown role zone (falls back to the engine default role)
    expect(binder.size).toBe(4);

    const copy = document.querySelector('#copy') as HTMLElement;
    copy.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 80 }) as DOMRect;
    binder.refresh();

    harness.pointer.move(40, 40);
    harness.clock.advance(16);
    expect(runtime.engines.cursor?.getSnapshot().role).toBe('text');
    expect(harness.dom.attributes.get('data-cursor-role')).toBe('text');
    // Role-only zones are not magnetic: the ring is not pulled toward the centre.
    const snapshot = runtime.engines.cursor?.getSnapshot();
    expect(snapshot?.ringX).toBeCloseTo(40, 0);

    binder.dispose();
    expect(runtime.engines.cursor?.diagnostics().magneticTargets).toBe(0);
  });

  it('is a safe no-op when the cursor engine is unavailable', () => {
    const fakeRuntime = { engines: { cursor: null } } as unknown as AppRuntime;
    const binder = createStaticMagneticBinder(fakeRuntime, { root: document });
    expect(() => binder.sync()).not.toThrow();
    expect(() => binder.refresh()).not.toThrow();
    expect(binder.size).toBe(0);
  });
});

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly targets = new Set<Element>();
  disconnected = false;
  constructor(private readonly callback: IntersectionObserverCallback) {
    FakeIntersectionObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.add(target);
  }
  unobserve(target: Element): void {
    this.targets.delete(target);
  }
  disconnect(): void {
    this.targets.clear();
    this.disconnected = true;
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  trigger(target: Element, isIntersecting: boolean): void {
    this.callback(
      [{ target, isIntersecting } as unknown as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

describe('createRevealController', () => {
  const originalObserver = globalThis.IntersectionObserver;

  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.removeAttribute('data-boot');
    document.body.innerHTML = '';
    FakeIntersectionObserver.instances = [];
    globalThis.IntersectionObserver =
      FakeIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalObserver;
  });

  it('leaves everything visible without arming when reduced motion is requested', () => {
    document.body.innerHTML = `<section data-reveal><h2>Title</h2></section>`;
    const section = document.querySelector('section') as HTMLElement;
    const controller = createRevealController({ reducedMotion: true });
    expect(FakeIntersectionObserver.instances).toHaveLength(0);
    expect(section.classList.contains(REVEAL_ARMED_CLASS)).toBe(false);
    expect(controller.introAnimated).toBe(false);
  });

  it('arms scroll elements and reveals them on intersection with stagger delay', () => {
    document.body.innerHTML = `
      <div data-reveal data-reveal-delay="2" id="a">A</div>
      <div data-reveal id="b">B</div>
    `;
    const a = document.querySelector('#a') as HTMLElement;
    const b = document.querySelector('#b') as HTMLElement;
    const controller = createRevealController();
    expect(a.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);
    expect(b.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);

    const observer = FakeIntersectionObserver.instances[0];
    expect(observer?.targets.size).toBe(2);
    observer?.trigger(a, true);
    expect(a.classList.contains(REVEAL_ARMED_CLASS)).toBe(false);
    expect(a.classList.contains(REVEAL_VISIBLE_CLASS)).toBe(true);
    expect(a.style.getPropertyValue('--ysa-reveal-delay')).toBe('140ms');
    expect(b.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);
    expect(observer?.targets.has(a)).toBe(false);
    controller.dispose();
  });

  it('does not animate the intro unless the boot overlay is on screen', () => {
    document.body.innerHTML = `<h1 data-reveal="intro" id="hero">Hero</h1>`;
    const hero = document.querySelector('#hero') as HTMLElement;

    const withoutOverlay = createRevealController();
    expect(withoutOverlay.introAnimated).toBe(false);
    expect(hero.className).toBe('');
    withoutOverlay.dispose();

    document.documentElement.setAttribute('data-boot', 'pending');
    const withOverlay = createRevealController({ introStaggerMs: 100 });
    expect(hero.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);
    // Waiting for the overlay to start leaving — nothing animates yet.
    vi.advanceTimersByTime(500);
    expect(withOverlay.introAnimated).toBe(false);
    expect(hero.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);

    document.dispatchEvent(new CustomEvent(BOOT_EVENTS.leaving));
    expect(withOverlay.introAnimated).toBe(true);
    vi.advanceTimersByTime(79);
    expect(hero.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hero.classList.contains(REVEAL_ARMED_CLASS)).toBe(false);
    expect(hero.classList.contains(REVEAL_VISIBLE_CLASS)).toBe(true);
    withOverlay.dispose();
  });

  it('reveals armed intro elements immediately if the boot is cancelled', () => {
    document.documentElement.setAttribute('data-boot', 'pending');
    document.body.innerHTML = `<h1 data-reveal="intro" id="hero">Hero</h1><p data-reveal id="below">Below</p>`;
    const hero = document.querySelector('#hero') as HTMLElement;
    const below = document.querySelector('#below') as HTMLElement;
    const controller = createRevealController();
    expect(hero.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);
    expect(below.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);
    document.dispatchEvent(new CustomEvent(BOOT_EVENTS.cancelled));
    expect(hero.classList.contains(REVEAL_ARMED_CLASS)).toBe(false);
    expect(hero.classList.contains(REVEAL_VISIBLE_CLASS)).toBe(true);
    expect(below.classList.contains(REVEAL_ARMED_CLASS)).toBe(false);
    expect(controller.introAnimated).toBe(false);
    controller.dispose();
  });

  it('reveals all pending elements when reduced motion turns on', () => {
    document.body.innerHTML = `<div data-reveal id="a">A</div>`;
    const a = document.querySelector('#a') as HTMLElement;
    const controller = createRevealController();
    expect(a.classList.contains(REVEAL_ARMED_CLASS)).toBe(true);
    controller.setReducedMotion(true);
    expect(a.classList.contains(REVEAL_ARMED_CLASS)).toBe(false);
    expect(a.classList.contains(REVEAL_VISIBLE_CLASS)).toBe(true);
    controller.dispose();
  });
});
