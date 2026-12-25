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
  PointerHandlers,
  PointerSample,
  PointerType,
  Unsubscribe,
} from './contracts';
import {
  createHeadlessMediaQueryAdapter,
  createHeadlessPointerAdapter,
  createHeadlessRafAdapter,
  createHeadlessViewportAdapter,
  createMemoryStorage,
  createNoopDomAdapter,
} from './headless';

function createBrowserDomAdapter(): IDomAdapter {
  const root = document.documentElement;
  return {
    getRootAttribute: (name) => root.getAttribute(name),
    setRootAttribute: (name, value) => {
      if (value === null) {
        root.removeAttribute(name);
      } else {
        root.setAttribute(name, value);
      }
    },
    setRootStyleProperty: (name, value) => root.style.setProperty(name, value),
    removeRootStyleProperty: (name) => root.style.removeProperty(name),
    addRootClass: (className) => root.classList.add(className),
    removeRootClass: (className) => root.classList.remove(className),
  };
}

/** localStorage with a graceful in-memory fallback (private mode, quota, disabled storage). */
function createBrowserStorageAdapter(): IStorageAdapter {
  const fallback = createMemoryStorage();
  let available = false;
  try {
    const probe = '__ysa_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    available = true;
  } catch {
    available = false;
  }
  if (!available) return fallback;
  return {
    getItem: (key) => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return fallback.getItem(key);
      }
    },
    setItem: (key, value) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        fallback.setItem(key, value);
      }
    },
    removeItem: (key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        fallback.removeItem(key);
      }
    },
  };
}

function createBrowserMediaQueryAdapter(): IMediaQueryAdapter {
  return {
    matches: (query) => window.matchMedia(query).matches,
    subscribe: (query, listener) => {
      const list = window.matchMedia(query);
      const handler = (event: MediaQueryListEvent): void => listener(event.matches);
      list.addEventListener('change', handler);
      return () => list.removeEventListener('change', handler);
    },
  };
}

function createBrowserVisibilityAdapter(): IVisibilityAdapter {
  return {
    isVisible: () => document.visibilityState === 'visible',
    subscribe: (listener) => {
      const handler = (): void => listener(document.visibilityState === 'visible');
      document.addEventListener('visibilitychange', handler);
      return () => document.removeEventListener('visibilitychange', handler);
    },
  };
}

function createBrowserViewportAdapter(): IViewportAdapter {
  return {
    getSize: () => ({ width: window.innerWidth, height: window.innerHeight }),
    subscribe: (listener) => {
      const handler = (): void =>
        listener({ width: window.innerWidth, height: window.innerHeight });
      window.addEventListener('resize', handler, { passive: true });
      return () => window.removeEventListener('resize', handler);
    },
  };
}

function toPointerType(value: string): PointerType {
  return value === 'mouse' || value === 'touch' || value === 'pen' ? value : 'unknown';
}

function createBrowserPointerAdapter(): IPointerAdapter {
  return {
    subscribe: (handlers: PointerHandlers): Unsubscribe => {
      const toSample = (event: PointerEvent): PointerSample => ({
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        pointerType: toPointerType(event.pointerType),
        timestamp: event.timeStamp,
      });
      const onMove = (event: PointerEvent): void => handlers.move?.(toSample(event));
      const onDown = (event: PointerEvent): void => handlers.down?.(toSample(event));
      const onUp = (event: PointerEvent): void => handlers.up?.(toSample(event));
      const onLeave = (): void => handlers.leave?.();

      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerdown', onDown, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });
      window.addEventListener('pointercancel', onUp, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave, { passive: true });

      return () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        document.documentElement.removeEventListener('pointerleave', onLeave);
      };
    },
  };
}

function createBrowserRafAdapter(): IRafAdapter {
  return {
    request: (callback) => window.requestAnimationFrame(callback),
    cancel: (handle) => window.cancelAnimationFrame(handle),
    now: () => performance.now(),
  };
}

/**
 * Concrete host bindings for the browser. Only ever called on the client.
 */
export function createBrowserPlatform(overrides: PlatformOverrides = {}): Platform {
  const inBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  if (!inBrowser) {
    return {
      kind: 'headless',
      raf: overrides.raf ?? createHeadlessRafAdapter(),
      dom: overrides.dom ?? createNoopDomAdapter(),
      storage: overrides.storage ?? createMemoryStorage(),
      mediaQuery: overrides.mediaQuery ?? createHeadlessMediaQueryAdapter(),
      visibility: overrides.visibility ?? {
        isVisible: () => true,
        subscribe: () => () => undefined,
      },
      viewport: overrides.viewport ?? createHeadlessViewportAdapter(),
      pointer: overrides.pointer ?? createHeadlessPointerAdapter(),
    };
  }
  return {
    kind: 'browser',
    raf: overrides.raf ?? createBrowserRafAdapter(),
    dom: overrides.dom ?? createBrowserDomAdapter(),
    storage: overrides.storage ?? createBrowserStorageAdapter(),
    mediaQuery: overrides.mediaQuery ?? createBrowserMediaQueryAdapter(),
    visibility: overrides.visibility ?? createBrowserVisibilityAdapter(),
    viewport: overrides.viewport ?? createBrowserViewportAdapter(),
    pointer: overrides.pointer ?? createBrowserPointerAdapter(),
  };
}
