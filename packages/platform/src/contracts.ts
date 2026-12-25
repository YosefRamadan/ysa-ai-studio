/**
 * Host-environment contracts (RFC-010).
 *
 * Engines depend on these interfaces only. They never touch `window`,
 * `document`, `navigator` or any other host global directly.
 */

export type Unsubscribe = () => void;

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface IRafAdapter {
  request(callback: (timestamp: number) => void): number;
  cancel(handle: number): void;
  now(): number;
}

export interface IDomAdapter {
  getRootAttribute(name: string): string | null;
  setRootAttribute(name: string, value: string | null): void;
  setRootStyleProperty(name: string, value: string): void;
  removeRootStyleProperty(name: string): void;
  addRootClass(className: string): void;
  removeRootClass(className: string): void;
}

export interface IStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface IMediaQueryAdapter {
  matches(query: string): boolean;
  subscribe(query: string, listener: (matches: boolean) => void): Unsubscribe;
}

export interface IVisibilityAdapter {
  isVisible(): boolean;
  subscribe(listener: (visible: boolean) => void): Unsubscribe;
}

export interface IViewportAdapter {
  getSize(): ViewportSize;
  subscribe(listener: (size: ViewportSize) => void): Unsubscribe;
}

export type PointerType = 'mouse' | 'touch' | 'pen' | 'unknown';

export interface PointerSample {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly pointerType: PointerType;
  readonly timestamp: number;
}

export interface PointerHandlers {
  move?(sample: PointerSample): void;
  down?(sample: PointerSample): void;
  up?(sample: PointerSample): void;
  leave?(): void;
}

export interface IPointerAdapter {
  subscribe(handlers: PointerHandlers): Unsubscribe;
}

/**
 * The complete set of host capabilities available to the runtime.
 * Injected explicitly through the Kernel — never read from a mutable global.
 */
export interface Platform {
  readonly kind: 'browser' | 'headless';
  readonly raf: IRafAdapter;
  readonly dom: IDomAdapter;
  readonly storage: IStorageAdapter;
  readonly mediaQuery: IMediaQueryAdapter;
  readonly visibility: IVisibilityAdapter;
  readonly viewport: IViewportAdapter;
  readonly pointer: IPointerAdapter;
}

export interface PlatformOverrides {
  readonly kind?: Platform['kind'];
  readonly raf?: IRafAdapter;
  readonly dom?: IDomAdapter;
  readonly storage?: IStorageAdapter;
  readonly mediaQuery?: IMediaQueryAdapter;
  readonly visibility?: IVisibilityAdapter;
  readonly viewport?: IViewportAdapter;
  readonly pointer?: IPointerAdapter;
}
