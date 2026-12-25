import type { CursorRole } from '@ysa/cursor-engine';
import type { AppRuntime } from '@ysa/react-integration';
import { BOOT_EVENTS } from './bootEvents';

/**
 * Document-level bindings for the static (Astro-rendered) parts of the page
 * that cannot use React hooks because they are not hydrated islands.
 *
 * The hydrated islands call these helpers once; no global state is stored —
 * everything is scoped to the runtime instance passed in.
 */

export const REVEAL_ARMED_CLASS = 'ysa-reveal--armed';
export const REVEAL_VISIBLE_CLASS = 'ysa-reveal--visible';

const MAGNETIC_SELECTOR = '[data-magnetic]';
const CURSOR_ROLE_SELECTOR = '[data-cursor-role]';
const BINDABLE_SELECTOR = `${MAGNETIC_SELECTOR}, ${CURSOR_ROLE_SELECTOR}`;
const CURSOR_ROLES: readonly CursorRole[] = ['cta', 'link', 'interactive', 'text'];

function readCursorRole(element: Element): CursorRole | undefined {
  const raw = element.getAttribute('data-cursor-role');
  return raw !== null && (CURSOR_ROLES as readonly string[]).includes(raw)
    ? (raw as CursorRole)
    : undefined;
}

export interface StaticMagneticBinder {
  /** Registers current `[data-magnetic]` elements not yet bound; removes detached ones. */
  sync(): void;
  /** Re-measures every registered target (call after scroll, resize or layout shifts). */
  refresh(): void;
  dispose(): void;
  readonly size: number;
}

function readNumberAttribute(element: Element, name: string): number | undefined {
  const raw = element.getAttribute(name);
  if (raw === null || raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * Binds static cursor targets to the Cursor Engine's field:
 *
 *  - `[data-magnetic]` elements become magnetic targets (CTAs and important
 *    actions). Supported attributes: `data-magnetic-radius`,
 *    `data-magnetic-strength`, `data-magnetic-priority`,
 *    `data-magnetic-hover-scale`.
 *  - `[data-cursor-role]` elements without `data-magnetic` become calm
 *    role-only zones (links, text blocks, small controls): they do not pull
 *    the ring, they only switch its state while the pointer is inside them.
 *
 * `data-cursor-role` accepts `cta`, `link`, `interactive` or `text`. Element
 * ids become `magnetic-<element id>` / `cursor-zone-<element id>` when present,
 * otherwise a stable generated id is used. Hydrated React components use
 * `useMagneticTarget` instead and must not set `data-magnetic`.
 */
export function createStaticMagneticBinder(
  runtime: AppRuntime,
  options: { root?: ParentNode; idPrefix?: string } = {},
): StaticMagneticBinder {
  const cursor = runtime.engines.cursor;
  const root: ParentNode = options.root ?? document;
  const idPrefix = options.idPrefix ?? 'magnetic-static';
  const registered = new Map<Element, () => void>();
  let nextIndex = 0;

  function register(element: Element): boolean {
    if (!cursor) return false;
    const magnetic = element.hasAttribute('data-magnetic');
    const role = readCursorRole(element);
    const elementId = element.id.trim();
    let id: string;
    if (magnetic) {
      if (elementId) id = `magnetic-${elementId}`;
      else {
        nextIndex += 1;
        id = `${idPrefix}-${nextIndex}`;
      }
    } else if (elementId) {
      id = `cursor-zone-${elementId}`;
    } else {
      nextIndex += 1;
      id = `cursor-zone-${idPrefix}-${nextIndex}`;
    }
    const rect = (): { left: number; top: number; width: number; height: number } => {
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, width: box.width, height: box.height };
    };
    let dispose: () => void;
    if (magnetic) {
      const radius = readNumberAttribute(element, 'data-magnetic-radius');
      const strength = readNumberAttribute(element, 'data-magnetic-strength');
      const priority = readNumberAttribute(element, 'data-magnetic-priority');
      const hoverScale = readNumberAttribute(element, 'data-magnetic-hover-scale');
      dispose = cursor.registerMagneticTarget({
        id,
        getRect: rect,
        ...(radius !== undefined ? { radius } : {}),
        ...(strength !== undefined ? { strength } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(hoverScale !== undefined ? { hoverScale } : {}),
        ...(role !== undefined ? { role } : {}),
      });
    } else {
      // Role-only zone: no attraction and no halo, hover state only.
      dispose = cursor.registerMagneticTarget({
        id,
        getRect: rect,
        radius: 0,
        strength: 0,
        ...(role !== undefined ? { role } : {}),
      });
    }
    registered.set(element, dispose);
    return true;
  }

  return {
    sync(): void {
      if (!cursor) return;
      const current = new Set<Element>(Array.from(root.querySelectorAll(BINDABLE_SELECTOR)));
      for (const [element, dispose] of [...registered]) {
        if (!current.has(element)) {
          dispose();
          registered.delete(element);
        }
      }
      let added = false;
      for (const element of current) {
        if (registered.has(element)) continue;
        if (register(element)) added = true;
      }
      if (added) cursor.refreshTargets();
    },
    refresh(): void {
      cursor?.refreshTargets();
    },
    dispose(): void {
      for (const dispose of registered.values()) dispose();
      registered.clear();
    },
    get size(): number {
      return registered.size;
    },
  };
}

export interface RevealControllerOptions {
  /** Document to scan. Defaults to the global document. */
  readonly root?: Document;
  /** Initial reduced-motion state. Defaults to false. */
  readonly reducedMotion?: boolean;
  /** Delay between consecutive hero ("intro") reveals, in ms. */
  readonly introStaggerMs?: number;
  /** Delay between staggered siblings when a scroll reveal has `data-reveal-delay`. */
  readonly scrollStaggerMs?: number;
}

export interface RevealController {
  /** True when the hero intro sequence actually ran (boot overlay was on screen). */
  readonly introAnimated: boolean;
  /** Reveals every pending element immediately and stops observing. */
  revealAll(): void;
  setReducedMotion(reduced: boolean): void;
  dispose(): void;
}

const DEFAULT_INTRO_STAGGER_MS = 110;
const DEFAULT_SCROLL_STAGGER_MS = 70;
const INTRO_START_DELAY_MS = 80;

function parseStep(value: string | null): number {
  if (!value) return 0;
  const step = Number.parseInt(value, 10);
  return Number.isFinite(step) && step > 0 ? step : 0;
}

/**
 * Progressive-enhancement scroll reveals.
 *
 * Elements are visible by default (no-JS, crawlers, reduced motion). Only when
 * this controller runs does it add `ysa-reveal--armed` (the hidden state) and
 * later `ysa-reveal--visible` once the element intersects the viewport.
 *
 * `data-reveal="intro"` marks above-the-fold hero content. It is animated only
 * when the boot overlay is actually on screen (`html[data-boot="pending"]` or
 * `"leaving"`), so there is never a visible flash of content hiding itself; on
 * repeat visits within the same session the hero simply renders. The sequence
 * starts when the overlay begins fading (`BOOT_EVENTS.leaving`), and is
 * revealed immediately if the boot is cancelled or fails.
 *
 * Any other `data-reveal` value (or an empty one) is a scroll reveal. An
 * optional `data-reveal-delay="N"` staggers siblings by N steps.
 */
export function createRevealController(options: RevealControllerOptions = {}): RevealController {
  const doc: Document = options.root ?? document;
  const introStaggerMs = options.introStaggerMs ?? DEFAULT_INTRO_STAGGER_MS;
  const scrollStaggerMs = options.scrollStaggerMs ?? DEFAULT_SCROLL_STAGGER_MS;
  const html = doc.documentElement;
  const bootState = html.getAttribute('data-boot');
  const introWasOnScreen = bootState === 'pending' || bootState === 'leaving';

  const introElements: HTMLElement[] = [];
  const scrollElements: HTMLElement[] = [];
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>('[data-reveal]'))) {
    if (element.getAttribute('data-reveal') === 'intro') introElements.push(element);
    else scrollElements.push(element);
  }

  const pending = new Set<HTMLElement>();
  const timers = new Set<number>();
  const steps = new Map<Element, number>();
  let observer: IntersectionObserver | null = null;
  let reduced = options.reducedMotion ?? false;
  let disposed = false;
  let introAnimated = false;
  let introStarted = false;
  let introCancelled = false;

  const clearTimers = (): void => {
    for (const timer of timers) window.clearTimeout(timer);
    timers.clear();
  };

  const reveal = (element: HTMLElement): void => {
    pending.delete(element);
    observer?.unobserve(element);
    element.classList.remove(REVEAL_ARMED_CLASS);
    element.classList.add(REVEAL_VISIBLE_CLASS);
  };

  const arm = (element: HTMLElement): void => {
    pending.add(element);
    element.classList.add(REVEAL_ARMED_CLASS);
  };

  const revealAll = (): void => {
    clearTimers();
    observer?.disconnect();
    observer = null;
    for (const element of [...pending]) reveal(element);
  };

  const startIntro = (): void => {
    if (introStarted || introCancelled || reduced || disposed) return;
    introStarted = true;
    introAnimated = true;
    introElements.forEach((element, index) => {
      const timer = window.setTimeout(
        () => {
          timers.delete(timer);
          reveal(element);
        },
        INTRO_START_DELAY_MS + index * introStaggerMs,
      );
      timers.add(timer);
    });
  };

  const cancelIntro = (): void => {
    if (introStarted) return;
    introCancelled = true;
    revealAll();
  };

  const onBootLeaving = (): void => startIntro();
  const onBootCancelled = (): void => cancelIntro();

  if (!reduced && typeof IntersectionObserver !== 'undefined') {
    if (introWasOnScreen && introElements.length > 0) {
      for (const element of introElements) arm(element);
      if (bootState === 'leaving') {
        // The overlay is already fading: start right away.
        startIntro();
      } else {
        doc.addEventListener(BOOT_EVENTS.leaving, onBootLeaving, { once: true });
        doc.addEventListener(BOOT_EVENTS.cancelled, onBootCancelled, { once: true });
      }
    }

    if (scrollElements.length > 0) {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const element = entry.target as HTMLElement;
            const step = steps.get(element) ?? 0;
            if (step > 0)
              element.style.setProperty('--ysa-reveal-delay', `${step * scrollStaggerMs}ms`);
            reveal(element);
          }
        },
        { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
      );
      for (const element of scrollElements) {
        steps.set(element, parseStep(element.getAttribute('data-reveal-delay')));
        arm(element);
        observer.observe(element);
      }
    }
  }

  return {
    get introAnimated(): boolean {
      return introAnimated;
    },
    revealAll,
    setReducedMotion(next: boolean): void {
      if (next === reduced) return;
      reduced = next;
      if (reduced) revealAll();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      doc.removeEventListener(BOOT_EVENTS.leaving, onBootLeaving);
      doc.removeEventListener(BOOT_EVENTS.cancelled, onBootCancelled);
      clearTimers();
      observer?.disconnect();
      observer = null;
    },
  };
}
