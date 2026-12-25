import type { StateEngine, StateStore } from '@ysa/state-engine';
import type { AccessibilityState, ThemeMode, ThemePreference } from '@ysa/theme-engine';

/** Page sections addressed by navigation, scroll spy, and footer links. */
export type SectionId = 'top' | 'studio' | 'work' | 'contact';

export interface UiState {
  readonly theme: ThemePreference;
  readonly resolvedTheme: ThemeMode;
  readonly accessibility: AccessibilityState;
  readonly booted: boolean;
}

export type ScrollDirection = 'idle' | 'up' | 'down';

export interface NavigationState {
  readonly open: boolean;
  readonly scrolled: boolean;
  readonly direction: ScrollDirection;
  /** Scroll progress through the document, 0..1. */
  readonly progress: number;
  readonly activeSection: SectionId;
}

export const STORE_NAMES = Object.freeze({
  ui: 'ui',
  navigation: 'navigation',
} as const);

export const INITIAL_UI_STATE: UiState = Object.freeze({
  theme: 'obsidian',
  resolvedTheme: 'obsidian',
  accessibility: Object.freeze({
    reducedMotion: false,
    highContrast: false,
    reducedTransparency: false,
  }),
  booted: false,
});

export const INITIAL_NAVIGATION_STATE: NavigationState = Object.freeze({
  open: false,
  scrolled: false,
  direction: 'idle',
  progress: 0,
  activeSection: 'top',
});

export interface AppStores {
  readonly ui: StateStore<UiState>;
  readonly navigation: StateStore<NavigationState>;
}

/** Registers the application's namespaced stores in the State Engine. */
export function registerAppStores(state: StateEngine): AppStores {
  return {
    ui: state.registerStore<UiState>(STORE_NAMES.ui, INITIAL_UI_STATE),
    navigation: state.registerStore<NavigationState>(
      STORE_NAMES.navigation,
      INITIAL_NAVIGATION_STATE,
    ),
  };
}

export interface NavigationActions {
  setOpen(open: boolean): void;
  open(): void;
  close(): void;
  toggle(): void;
  setScroll(patch: { scrolled?: boolean; direction?: ScrollDirection; progress?: number }): void;
  setActiveSection(section: SectionId): void;
  reset(): void;
}

/** Stable action creators bound to the navigation store (no React dependency). */
export function createNavigationActions(store: StateStore<NavigationState>): NavigationActions {
  return {
    setOpen: (open) =>
      store.setState((previous) => (previous.open === open ? previous : { ...previous, open })),
    open: () =>
      store.setState((previous) => (previous.open ? previous : { ...previous, open: true })),
    close: () =>
      store.setState((previous) => (previous.open ? { ...previous, open: false } : previous)),
    toggle: () => store.setState((previous) => ({ ...previous, open: !previous.open })),
    setScroll: (patch) =>
      store.setState((previous) => {
        const next: NavigationState = {
          ...previous,
          scrolled: patch.scrolled ?? previous.scrolled,
          direction: patch.direction ?? previous.direction,
          progress: patch.progress ?? previous.progress,
        };
        return next.scrolled === previous.scrolled &&
          next.direction === previous.direction &&
          next.progress === previous.progress
          ? previous
          : next;
      }),
    setActiveSection: (section) =>
      store.setState((previous) =>
        previous.activeSection === section ? previous : { ...previous, activeSection: section },
      ),
    reset: () => store.setState(INITIAL_NAVIGATION_STATE),
  };
}

export const NOOP_NAVIGATION_ACTIONS: NavigationActions = Object.freeze({
  setOpen: () => undefined,
  open: () => undefined,
  close: () => undefined,
  toggle: () => undefined,
  setScroll: () => undefined,
  setActiveSection: () => undefined,
  reset: () => undefined,
});
