import type { EventBus } from '@ysa/event-engine';
import type { Kernel } from '@ysa/kernel';
import type { CursorEngine } from '@ysa/cursor-engine';
import type { InteractionEngine } from '@ysa/interaction-engine';
import type { MotionEngine } from '@ysa/motion-engine';
import type { Platform } from '@ysa/platform';
import type { SceneEngine } from '@ysa/scene-engine';
import type { StateEngine } from '@ysa/state-engine';
import type { ThemeEngine } from '@ysa/theme-engine';
import { createNavigationActions } from './stores';
import type { AppStores, NavigationActions } from './stores';

/**
 * Engine instances exposed to the UI layer through @ysa/react-integration.
 * `cursor` and `scene` are optional enhancements: they are `null` when the
 * kernel isolated a non-critical failure and the UI falls back gracefully.
 */
export interface AppEngines {
  readonly state: StateEngine;
  readonly theme: ThemeEngine;
  readonly motion: MotionEngine;
  readonly interaction: InteractionEngine;
  readonly cursor: CursorEngine | null;
  readonly scene: SceneEngine | null;
}

/**
 * The fully booted application runtime.
 *
 * Created once per document by the app bootstrap and injected into React via
 * <RuntimeProvider>. It is a plain immutable reference — engine state lives
 * inside the engines and is read through external-store subscriptions.
 */
export interface AppRuntime {
  readonly kernel: Kernel;
  readonly platform: Platform;
  readonly events: EventBus;
  readonly engines: AppEngines;
  readonly stores: AppStores;
  readonly navigation: NavigationActions;
}

/**
 * Helper for app bootstraps: builds the runtime object from already-booted
 * engines. Kept pure so tests can construct a runtime around a headless kernel.
 */
export function createAppRuntime(input: {
  readonly kernel: Kernel;
  readonly platform: Platform;
  readonly events: EventBus;
  readonly engines: AppEngines;
  readonly stores: AppStores;
}): AppRuntime {
  return Object.freeze({
    kernel: input.kernel,
    platform: input.platform,
    events: input.events,
    engines: input.engines,
    stores: input.stores,
    navigation: createNavigationActions(input.stores.navigation),
  });
}
