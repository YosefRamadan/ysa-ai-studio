import type {
  IDomAdapter,
  IMediaQueryAdapter,
  IPointerAdapter,
  IRafAdapter,
  IStorageAdapter,
  IVisibilityAdapter,
  IViewportAdapter,
  Platform,
  PlatformOverrides,
  Unsubscribe,
} from './contracts';

const noop = (): void => undefined;

export function createMemoryStorage(seed?: Readonly<Record<string, string>>): IStorageAdapter {
  const data = new Map<string, string>(seed ? Object.entries(seed) : undefined);
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, String(value));
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

export function createNoopDomAdapter(): IDomAdapter {
  return {
    getRootAttribute: () => null,
    setRootAttribute: noop,
    setRootStyleProperty: noop,
    removeRootStyleProperty: noop,
    addRootClass: noop,
    removeRootClass: noop,
  };
}

export function createHeadlessMediaQueryAdapter(): IMediaQueryAdapter {
  return {
    matches: () => false,
    subscribe: () => noop,
  };
}

export function createHeadlessVisibilityAdapter(): IVisibilityAdapter {
  return {
    isVisible: () => true,
    subscribe: () => noop,
  };
}

export function createHeadlessViewportAdapter(): IViewportAdapter {
  return {
    getSize: () => ({ width: 1280, height: 720 }),
    subscribe: () => noop,
  };
}

export function createHeadlessPointerAdapter(): IPointerAdapter {
  return {
    subscribe: () => noop,
  };
}

/** Timer-backed RAF used outside the browser (SSR safety, Node tests). */
export function createHeadlessRafAdapter(): IRafAdapter {
  let nextHandle = 1;
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  return {
    request: (callback) => {
      const handle = nextHandle++;
      const timer = setTimeout(() => {
        timers.delete(handle);
        callback(performance.now());
      }, 16);
      timers.set(handle, timer);
      return handle;
    },
    cancel: (handle) => {
      const timer = timers.get(handle);
      if (timer !== undefined) {
        clearTimeout(timer);
        timers.delete(handle);
      }
    },
    now: () => performance.now(),
  };
}

/**
 * Builds a fully functional, side-effect-free platform for non-browser hosts
 * (SSR, tests, workers) so every engine can boot without a DOM.
 */
export function createHeadlessPlatform(overrides: PlatformOverrides = {}): Platform {
  return {
    kind: overrides.kind ?? 'headless',
    raf: overrides.raf ?? createHeadlessRafAdapter(),
    dom: overrides.dom ?? createNoopDomAdapter(),
    storage: overrides.storage ?? createMemoryStorage(),
    mediaQuery: overrides.mediaQuery ?? createHeadlessMediaQueryAdapter(),
    visibility: overrides.visibility ?? createHeadlessVisibilityAdapter(),
    viewport: overrides.viewport ?? createHeadlessViewportAdapter(),
    pointer: overrides.pointer ?? createHeadlessPointerAdapter(),
  };
}

export type { Unsubscribe };
