import type {
  Platform,
  PlatformOverrides,
  PointerHandlers,
  PointerSample,
  PointerType,
  Unsubscribe,
  ViewportSize,
} from './contracts';

const DEFAULT_MEDIA: Readonly<Record<string, boolean>> = {
  '(prefers-color-scheme: dark)': true,
  '(prefers-color-scheme: light)': false,
  '(prefers-reduced-motion: reduce)': false,
  '(prefers-contrast: more)': false,
  '(prefers-reduced-transparency: reduce)': false,
  '(pointer: fine)': true,
  '(hover: hover)': true,
};

export interface TestPlatformOptions {
  readonly reducedMotion?: boolean;
  readonly darkScheme?: boolean;
  readonly finePointer?: boolean;
}

export interface TestClock {
  advance(ms: number): void;
  now(): number;
  pendingFrames(): number;
}

export interface TestPlatformHarness {
  readonly platform: Platform;
  readonly dom: {
    readonly attributes: Map<string, string | null>;
    readonly classes: Set<string>;
    readonly styles: Map<string, string>;
  };
  readonly storage: Map<string, string>;
  readonly clock: TestClock;
  readonly media: { set(query: string, matches: boolean): void; matches(query: string): boolean };
  readonly visibility: { set(visible: boolean): void };
  readonly viewport: { set(width: number, height: number): void };
  readonly pointer: {
    move(x: number, y: number, pointerType?: PointerType, id?: number): void;
    down(x: number, y: number, pointerType?: PointerType, id?: number): void;
    up(x: number, y: number, pointerType?: PointerType, id?: number): void;
    leave(): void;
  };
}

/**
 * Deterministic platform double for tests and diagnostics.
 * No timers, no DOM — every side effect is driven manually.
 */
export function createTestPlatform(
  options: TestPlatformOptions = {},
  overrides: PlatformOverrides = {},
): TestPlatformHarness {
  const frames = new Map<number, (timestamp: number) => void>();
  let nextFrameHandle = 1;
  let now = 0;

  const clock: TestClock = {
    advance: (ms) => {
      now += ms;
      const batch = [...frames.entries()];
      frames.clear();
      for (const [, callback] of batch) callback(now);
    },
    now: () => now,
    pendingFrames: () => frames.size,
  };

  const attributes = new Map<string, string | null>();
  const classes = new Set<string>();
  const styles = new Map<string, string>();
  const storage = new Map<string, string>();

  const mediaState = new Map<string, boolean>([
    ...Object.entries(DEFAULT_MEDIA),
    ['(prefers-color-scheme: dark)', options.darkScheme ?? true],
    ['(prefers-color-scheme: light)', !(options.darkScheme ?? true)],
    ['(prefers-reduced-motion: reduce)', options.reducedMotion ?? false],
    ['(pointer: fine)', options.finePointer ?? true],
    ['(hover: hover)', options.finePointer ?? true],
  ]);
  const mediaListeners = new Map<string, Set<(matches: boolean) => void>>();

  const visibilityListeners = new Set<(visible: boolean) => void>();
  let visible = true;

  const viewportListeners = new Set<(size: ViewportSize) => void>();
  let viewportSize: ViewportSize = { width: 1440, height: 900 };

  const pointerHandlers = new Set<PointerHandlers>();

  const platform: Platform = {
    kind: 'headless',
    raf: {
      request: (callback) => {
        const handle = nextFrameHandle++;
        frames.set(handle, callback);
        return handle;
      },
      cancel: (handle) => {
        frames.delete(handle);
      },
      now: () => now,
    },
    dom: {
      getRootAttribute: (name) => attributes.get(name) ?? null,
      setRootAttribute: (name, value) => {
        attributes.set(name, value);
      },
      setRootStyleProperty: (name, value) => {
        styles.set(name, value);
      },
      removeRootStyleProperty: (name) => {
        styles.delete(name);
      },
      addRootClass: (className) => {
        classes.add(className);
      },
      removeRootClass: (className) => {
        classes.delete(className);
      },
    },
    storage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => {
        storage.set(key, value);
      },
      removeItem: (key) => {
        storage.delete(key);
      },
    },
    mediaQuery: {
      matches: (query) => mediaState.get(query) ?? false,
      subscribe: (query, listener): Unsubscribe => {
        let set = mediaListeners.get(query);
        if (!set) {
          set = new Set();
          mediaListeners.set(query, set);
        }
        set.add(listener);
        return () => {
          set?.delete(listener);
        };
      },
    },
    visibility: {
      isVisible: () => visible,
      subscribe: (listener): Unsubscribe => {
        visibilityListeners.add(listener);
        return () => {
          visibilityListeners.delete(listener);
        };
      },
    },
    viewport: {
      getSize: () => viewportSize,
      subscribe: (listener): Unsubscribe => {
        viewportListeners.add(listener);
        return () => {
          viewportListeners.delete(listener);
        };
      },
    },
    pointer: {
      subscribe: (handlers): Unsubscribe => {
        pointerHandlers.add(handlers);
        return () => {
          pointerHandlers.delete(handlers);
        };
      },
    },
  };

  const sample = (x: number, y: number, pointerType: PointerType, id: number): PointerSample => ({
    id,
    x,
    y,
    pointerType,
    timestamp: now,
  });

  const merged: Platform = { ...platform, ...overrides };

  return {
    platform: merged,
    dom: { attributes, classes, styles },
    storage,
    clock,
    media: {
      set: (query, matchesValue) => {
        const previous = mediaState.get(query) ?? false;
        mediaState.set(query, matchesValue);
        if (previous !== matchesValue) {
          for (const listener of mediaListeners.get(query) ?? []) listener(matchesValue);
        }
      },
      matches: (query) => mediaState.get(query) ?? false,
    },
    visibility: {
      set: (nextVisible) => {
        if (visible === nextVisible) return;
        visible = nextVisible;
        for (const listener of visibilityListeners) listener(visible);
      },
    },
    viewport: {
      set: (width, height) => {
        viewportSize = { width, height };
        for (const listener of viewportListeners) listener(viewportSize);
      },
    },
    pointer: {
      move: (x, y, pointerType = 'mouse', id = 1) => {
        for (const handlers of pointerHandlers) handlers.move?.(sample(x, y, pointerType, id));
      },
      down: (x, y, pointerType = 'mouse', id = 1) => {
        for (const handlers of pointerHandlers) handlers.down?.(sample(x, y, pointerType, id));
      },
      up: (x, y, pointerType = 'mouse', id = 1) => {
        for (const handlers of pointerHandlers) handlers.up?.(sample(x, y, pointerType, id));
      },
      leave: () => {
        for (const handlers of pointerHandlers) handlers.leave?.();
      },
    },
  };
}
