import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';
import type { CursorRole } from '@ysa/cursor-engine';
import type { StateStore } from '@ysa/state-engine';
import type { ThemePreference, ThemeSnapshot } from '@ysa/theme-engine';
import { useRuntime } from './context';
import { INITIAL_NAVIGATION_STATE, NOOP_NAVIGATION_ACTIONS } from './stores';
import type { NavigationActions, NavigationState } from './stores';

/** Stable fallback snapshot used during SSR and before the runtime has loaded. */
export const DEFAULT_THEME_SNAPSHOT: ThemeSnapshot = Object.freeze({
  preference: 'obsidian',
  resolved: 'obsidian',
  accessibility: Object.freeze({
    reducedMotion: false,
    highContrast: false,
    reducedTransparency: false,
  }),
});

/**
 * Subscribes a component to a State Engine store. Returns `null` while the
 * runtime is still loading; pass a store reference (not a name) so the
 * subscription is stable across renders.
 */
export function useStore<S>(store: StateStore<S> | null): Readonly<S> | null {
  const subscribe = useCallback(
    (onChange: () => void) => (store ? store.subscribe(onChange) : () => undefined),
    [store],
  );
  const getSnapshot = useCallback(() => (store ? store.getState() : null), [store]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export interface ThemeController {
  /** True once the runtime is available and the engine responds to actions. */
  readonly ready: boolean;
  readonly snapshot: ThemeSnapshot;
  readonly preference: ThemePreference;
  readonly resolved: ThemeSnapshot['resolved'];
  readonly accessibility: ThemeSnapshot['accessibility'];
  readonly reducedMotion: boolean;
  setTheme(preference: ThemePreference): void;
  toggleTheme(): void;
}

/** Theme Engine binding (RFC-011): reactive snapshot + stable action callbacks. */
export function useTheme(): ThemeController {
  const runtime = useRuntime();
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!runtime) return () => undefined;
      return runtime.engines.theme.subscribe(onChange);
    },
    [runtime],
  );
  const getSnapshot = useCallback(
    () => (runtime ? runtime.engines.theme.getSnapshot() : DEFAULT_THEME_SNAPSHOT),
    [runtime],
  );
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_THEME_SNAPSHOT);

  const setTheme = useCallback(
    (preference: ThemePreference) => {
      runtime?.engines.theme.setTheme(preference);
    },
    [runtime],
  );
  const toggleTheme = useCallback(() => {
    runtime?.engines.theme.toggleTheme();
  }, [runtime]);

  return {
    ready: runtime !== null,
    snapshot,
    preference: snapshot.preference,
    resolved: snapshot.resolved,
    accessibility: snapshot.accessibility,
    reducedMotion: snapshot.accessibility.reducedMotion,
    setTheme,
    toggleTheme,
  };
}

export interface MotionBinding {
  readonly reducedMotion: boolean;
  /** Live frame rate reported by the motion loop (0 when idle). */
  readonly fps: number;
}

/**
 * Motion Engine binding. `reducedMotion` is reactive; `fps` is sampled on
 * render and is intended for diagnostics, not for continuous UI.
 */
export function useMotion(): MotionBinding {
  const runtime = useRuntime();
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!runtime) return () => undefined;
      return runtime.engines.motion.subscribeReducedMotion(() => onChange());
    },
    [runtime],
  );
  const getSnapshot = useCallback(
    () => (runtime ? runtime.engines.motion.reducedMotion : false),
    [runtime],
  );
  const reducedMotion = useSyncExternalStore(subscribe, getSnapshot, () => false);
  return { reducedMotion, fps: runtime ? runtime.engines.motion.stats().fps : 0 };
}

export interface NavigationBinding {
  readonly ready: boolean;
  readonly state: NavigationState;
  readonly actions: NavigationActions;
}

/** Navigation store binding (RFC-015). Falls back to inert defaults during SSR. */
export function useNavigation(): NavigationBinding {
  const runtime = useRuntime();
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!runtime) return () => undefined;
      return runtime.stores.navigation.subscribe(onChange);
    },
    [runtime],
  );
  const getSnapshot = useCallback(
    () => (runtime ? runtime.stores.navigation.getState() : INITIAL_NAVIGATION_STATE),
    [runtime],
  );
  const state = useSyncExternalStore(subscribe, getSnapshot, () => INITIAL_NAVIGATION_STATE);
  return {
    ready: runtime !== null,
    state,
    actions: runtime ? runtime.navigation : NOOP_NAVIGATION_ACTIONS,
  };
}

export interface MagneticTargetConfig {
  /** Unique id; defaults to a React-generated id. */
  readonly id?: string;
  /** Distance (px) outside the element where attraction starts. */
  readonly radius?: number;
  /** Maximum pull toward the element center, 0..1. */
  readonly strength?: number;
  readonly priority?: number;
  readonly hoverScale?: number;
  /** Semantic cursor role; supplies role-based priority/hoverScale defaults. */
  readonly role?: CursorRole;
  readonly enabled?: boolean;
}

/**
 * Cursor Engine binding (RFC-008): registers the referenced element as a
 * magnetic target once the runtime is available. Returns a ref to attach.
 */
export function useMagneticTarget<T extends HTMLElement = HTMLElement>(
  config: MagneticTargetConfig = {},
): RefObject<T | null> {
  const runtime = useRuntime();
  const ref = useRef<T | null>(null);
  const generatedId = useId();
  const { id, radius, strength, priority, hoverScale, role, enabled = true } = config;
  const targetId = id ?? `magnetic-${generatedId}`;

  useEffect(() => {
    const element = ref.current;
    const cursor = runtime?.engines.cursor;
    if (!runtime || !cursor || !element || !enabled) return;
    const dispose = cursor.registerMagneticTarget({
      id: targetId,
      getRect: () => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      },
      ...(radius !== undefined ? { radius } : {}),
      ...(strength !== undefined ? { strength } : {}),
      ...(priority !== undefined ? { priority } : {}),
      ...(hoverScale !== undefined ? { hoverScale } : {}),
      ...(role !== undefined ? { role } : {}),
    });
    cursor.refreshTargets();
    return dispose;
  }, [runtime, enabled, targetId, radius, strength, priority, hoverScale, role]);

  return ref;
}
