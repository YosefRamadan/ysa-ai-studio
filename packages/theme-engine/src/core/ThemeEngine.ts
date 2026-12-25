import type { IDomAdapter, IMediaQueryAdapter, IStorageAdapter } from '@ysa/platform';
import { DEFAULT_THEMES, THEME_MODES } from '../tokens/DefaultThemes';
import type { ThemeMode, ThemePreference, ThemeTokens } from '../tokens/schema';
import {
  A11Y_QUERIES,
  DEFAULT_PREFERENCE,
  THEME_ATTRIBUTE,
  THEME_EVENTS,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  THEME_TRANSITION_CLASS,
} from './constants';

export interface AccessibilityState {
  readonly reducedMotion: boolean;
  readonly highContrast: boolean;
  readonly reducedTransparency: boolean;
}

export interface ThemeSnapshot {
  readonly preference: ThemePreference;
  readonly resolved: ThemeMode;
  readonly accessibility: AccessibilityState;
}

/** Optional bridge into the State Engine (kept as a port to avoid package coupling). */
export interface ThemeStatePort {
  setTheme(current: ThemePreference, resolved: ThemeMode): void;
  setAccessibility(state: AccessibilityState): void;
}

export interface ThemeEventsPort {
  emit(type: string, payload?: unknown): void;
}

export interface ThemeEngineOptions {
  readonly dom: IDomAdapter;
  readonly storage: IStorageAdapter;
  readonly mediaQuery: IMediaQueryAdapter;
  readonly events?: ThemeEventsPort;
  readonly state?: ThemeStatePort;
  readonly themes?: Readonly<Record<ThemeMode, ThemeTokens>>;
  readonly defaultPreference?: ThemePreference;
  /** Duration of the global color transition when switching themes. */
  readonly transitionMs?: number;
}

export type ThemeListener = (snapshot: ThemeSnapshot) => void;

export interface ThemeChangedPayload {
  readonly theme: ThemeMode;
  readonly previous: ThemeMode;
  readonly preference: ThemePreference;
}

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && (THEME_MODES as readonly string[]).includes(value);
}

function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/**
 * Theme Engine (RFC-002).
 *
 * Scope implemented in this slice:
 *  - preference resolution (explicit theme or system), persistence, cross-tab storage sync
 *  - root `data-theme` + `color-scheme` application (zero React re-renders)
 *  - optional global 800ms color transition, disabled for reduced motion
 *  - OS accessibility observation (motion, contrast, transparency)
 *  - subscription + event emission for DOM, WebGL and React consumers
 *
 * Deferred: programmatic token overrides (`setOverride`/`clearOverrides`),
 * runtime palette generation, holiday/brand skins.
 */
export class ThemeEngine {
  private readonly dom: IDomAdapter;
  private readonly storage: IStorageAdapter;
  private readonly mediaQuery: IMediaQueryAdapter;
  private readonly events: ThemeEventsPort | undefined;
  private readonly state: ThemeStatePort | undefined;
  private readonly themes: Readonly<Record<ThemeMode, ThemeTokens>>;
  private readonly defaultPreference: ThemePreference;
  private readonly transitionMs: number;
  private readonly listeners = new Set<ThemeListener>();
  private readonly mediaUnsubscribes: Array<() => void> = [];

  private preference: ThemePreference = DEFAULT_PREFERENCE;
  private resolved: ThemeMode = DEFAULT_PREFERENCE;
  private accessibility: AccessibilityState = Object.freeze({
    reducedMotion: false,
    highContrast: false,
    reducedTransparency: false,
  });
  private snapshot: ThemeSnapshot = Object.freeze({
    preference: DEFAULT_PREFERENCE,
    resolved: DEFAULT_PREFERENCE,
    accessibility: this.accessibility,
  });
  private initialized = false;
  private transitionTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: ThemeEngineOptions) {
    this.dom = options.dom;
    this.storage = options.storage;
    this.mediaQuery = options.mediaQuery;
    this.events = options.events;
    this.state = options.state;
    this.themes = options.themes ?? DEFAULT_THEMES;
    this.defaultPreference = options.defaultPreference ?? DEFAULT_PREFERENCE;
    this.transitionMs = options.transitionMs ?? 800;
  }

  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;

    const stored = this.storage.getItem(THEME_STORAGE_KEY);
    const restoredPreference = isThemePreference(stored)
      ? stored
      : isThemeMode(stored)
        ? stored
        : this.defaultPreference;
    this.preference = restoredPreference;
    this.resolved = this.resolvePreference(this.preference);
    this.accessibility = Object.freeze({
      reducedMotion: this.mediaQuery.matches(A11Y_QUERIES.reducedMotion),
      highContrast: this.mediaQuery.matches(A11Y_QUERIES.highContrast),
      reducedTransparency: this.mediaQuery.matches(A11Y_QUERIES.reducedTransparency),
    });
    this.applyToDom(this.resolved, false);
    this.attachMediaListeners();
    this.syncState();
    this.refreshSnapshot(false);
  }

  setTheme(preference: ThemePreference): void {
    this.assertInitialized();
    if (!isThemePreference(preference)) {
      throw new Error(`Unknown theme preference "${String(preference)}".`);
    }
    if (preference === this.preference) return;

    this.preference = preference;
    this.storage.setItem(THEME_STORAGE_KEY, preference);
    const nextResolved = this.resolvePreference(preference);

    if (nextResolved !== this.resolved) {
      const previous = this.resolved;
      this.resolved = nextResolved;
      this.applyToDom(nextResolved, true);
      this.events?.emit(THEME_EVENTS.changed, {
        theme: nextResolved,
        previous,
        preference,
      } satisfies ThemeChangedPayload);
    }
    this.syncState();
    this.refreshSnapshot(true);
  }

  /** Switches to the opposite resolved theme, making the choice explicit. */
  toggleTheme(): void {
    this.assertInitialized();
    this.setTheme(this.resolved === 'obsidian' ? 'slate' : 'obsidian');
  }

  getPreference(): ThemePreference {
    return this.preference;
  }

  getResolvedTheme(): ThemeMode {
    return this.resolved;
  }

  getSnapshot(): ThemeSnapshot {
    return this.snapshot;
  }

  getTokens(): ThemeTokens {
    return this.themes[this.resolved];
  }

  getAccessibilityState(): AccessibilityState {
    return this.accessibility;
  }

  subscribe(listener: ThemeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    for (const unsubscribe of this.mediaUnsubscribes) unsubscribe();
    this.mediaUnsubscribes.length = 0;
    this.clearTransitionTimer();
    this.dom.removeRootClass(THEME_TRANSITION_CLASS);
    this.listeners.clear();
    this.initialized = false;
  }

  /** Handles cross-tab preference changes (wired to the browser `storage` event by bootstrap). */
  handleExternalPreferenceChange(value: string | null): void {
    if (!this.initialized) return;
    const next = isThemePreference(value) ? value : this.defaultPreference;
    if (next === this.preference) return;
    this.preference = next;
    const nextResolved = this.resolvePreference(next);
    if (nextResolved !== this.resolved) {
      const previous = this.resolved;
      this.resolved = nextResolved;
      this.applyToDom(nextResolved, true);
      this.events?.emit(THEME_EVENTS.changed, {
        theme: nextResolved,
        previous,
        preference: next,
      } satisfies ThemeChangedPayload);
    }
    this.syncState();
    this.refreshSnapshot(true);
  }

  private resolvePreference(preference: ThemePreference): ThemeMode {
    if (preference === 'system') {
      return this.mediaQuery.matches(A11Y_QUERIES.darkScheme) ? 'obsidian' : 'slate';
    }
    return preference;
  }

  private applyToDom(theme: ThemeMode, animate: boolean): void {
    this.dom.setRootAttribute(THEME_ATTRIBUTE, theme);
    this.dom.setRootStyleProperty('color-scheme', this.themes[theme].mode);
    if (animate && !this.accessibility.reducedMotion && this.transitionMs > 0) {
      this.clearTransitionTimer();
      this.dom.addRootClass(THEME_TRANSITION_CLASS);
      this.transitionTimer = setTimeout(() => {
        this.dom.removeRootClass(THEME_TRANSITION_CLASS);
        this.transitionTimer = undefined;
      }, this.transitionMs + 50);
    } else {
      this.clearTransitionTimer();
      this.dom.removeRootClass(THEME_TRANSITION_CLASS);
    }
  }

  private attachMediaListeners(): void {
    this.mediaUnsubscribes.push(
      this.mediaQuery.subscribe(A11Y_QUERIES.darkScheme, (isDark) => {
        if (this.preference !== 'system') return;
        const next = isDark ? 'obsidian' : 'slate';
        if (next === this.resolved) return;
        const previous = this.resolved;
        this.resolved = next;
        this.applyToDom(next, true);
        this.events?.emit(THEME_EVENTS.changed, {
          theme: next,
          previous,
          preference: 'system',
        } satisfies ThemeChangedPayload);
        this.syncState();
        this.refreshSnapshot(true);
      }),
    );
    this.mediaUnsubscribes.push(
      this.mediaQuery.subscribe(A11Y_QUERIES.reducedMotion, (matches) => {
        this.updateAccessibility({ reducedMotion: matches });
      }),
    );
    this.mediaUnsubscribes.push(
      this.mediaQuery.subscribe(A11Y_QUERIES.highContrast, (matches) => {
        this.updateAccessibility({ highContrast: matches });
      }),
    );
    this.mediaUnsubscribes.push(
      this.mediaQuery.subscribe(A11Y_QUERIES.reducedTransparency, (matches) => {
        this.updateAccessibility({ reducedTransparency: matches });
      }),
    );
  }

  private updateAccessibility(patch: Partial<AccessibilityState>): void {
    const next: AccessibilityState = Object.freeze({ ...this.accessibility, ...patch });
    if (
      next.reducedMotion === this.accessibility.reducedMotion &&
      next.highContrast === this.accessibility.highContrast &&
      next.reducedTransparency === this.accessibility.reducedTransparency
    ) {
      return;
    }
    this.accessibility = next;
    if (next.reducedMotion) {
      this.clearTransitionTimer();
      this.dom.removeRootClass(THEME_TRANSITION_CLASS);
    }
    this.state?.setAccessibility(next);
    this.events?.emit(THEME_EVENTS.a11yChanged, next);
    this.refreshSnapshot(true);
  }

  private syncState(): void {
    this.state?.setTheme(this.preference, this.resolved);
    this.state?.setAccessibility(this.accessibility);
  }

  private refreshSnapshot(notify: boolean): void {
    this.snapshot = Object.freeze({
      preference: this.preference,
      resolved: this.resolved,
      accessibility: this.accessibility,
    });
    if (!notify) return;
    for (const listener of [...this.listeners]) listener(this.snapshot);
  }

  private clearTransitionTimer(): void {
    if (this.transitionTimer !== undefined) {
      clearTimeout(this.transitionTimer);
      this.transitionTimer = undefined;
    }
  }

  private assertInitialized(): void {
    if (!this.initialized) throw new Error('ThemeEngine must be initialized before use.');
  }
}
