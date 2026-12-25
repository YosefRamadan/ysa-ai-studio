export type {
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
  ViewportSize,
} from './contracts';
export {
  createHeadlessMediaQueryAdapter,
  createHeadlessPlatform,
  createHeadlessPointerAdapter,
  createHeadlessRafAdapter,
  createHeadlessViewportAdapter,
  createHeadlessVisibilityAdapter,
  createMemoryStorage,
  createNoopDomAdapter,
} from './headless';
export { createBrowserPlatform } from './browser';
export { createTestPlatform } from './testkit';
export type { TestClock, TestPlatformHarness, TestPlatformOptions } from './testkit';
