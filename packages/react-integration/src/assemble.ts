import { EventBus } from '@ysa/event-engine';
import { Kernel } from '@ysa/kernel';
import type { KernelDiagnostics } from '@ysa/kernel';
import { StateEngine } from '@ysa/state-engine';
import { ThemeEngine } from '@ysa/theme-engine';
import { MotionEngine } from '@ysa/motion-engine';
import { InteractionEngine } from '@ysa/interaction-engine';
import { CursorEngine } from '@ysa/cursor-engine';
import { SceneEngine } from '@ysa/scene-engine';
import type { Platform } from '@ysa/platform';
import { createAppRuntime } from './runtime';
import type { AppEngines, AppRuntime } from './runtime';
import { registerAppStores } from './stores';
import type { AppStores, UiState } from './stores';

/** Engine ids registered in the Kernel. Stable strings used across diagnostics and tests. */
export const ENGINE_IDS = Object.freeze({
  state: 'state',
  theme: 'theme',
  motion: 'motion',
  interaction: 'interaction',
  cursor: 'cursor',
  scene: 'scene',
} as const);

export interface EngineProgressEvent {
  readonly engineId: string;
  readonly ready: boolean;
  readonly error?: string;
}

export interface BootRuntimeOptions {
  readonly platform: Platform;
  /** Provide a bus to observe boot events; otherwise the kernel creates one. */
  readonly events?: EventBus;
  readonly onEngineError?: (error: unknown, engineId: string) => void;
  /** Called as each engine becomes ready or fails — drives real boot diagnostics. */
  readonly onEngineProgress?: (event: EngineProgressEvent) => void;
}

export interface BootedRuntime {
  readonly runtime: AppRuntime;
  readonly diagnostics: KernelDiagnostics;
}

/**
 * Composition root of the runtime (RFC-001 / RFC-012).
 *
 * Registers the engines and their dependency graph in the Kernel:
 *
 *   state -> theme
 *   state -> motion -> cursor (interaction -> cursor), motion -> scene
 *
 * `cursor` and `scene` are non-critical: if either fails to start the rest of
 * the experience still boots and the UI degrades to native cursor / static
 * hero artwork. `state`, `theme`, `motion` and `interaction` are critical.
 */
export async function bootAppRuntime(options: BootRuntimeOptions): Promise<BootedRuntime> {
  const events = options.events ?? new EventBus();
  const kernel = new Kernel({
    platform: options.platform,
    events,
    ...(options.onEngineError ? { onError: options.onEngineError } : {}),
  });

  const storesRef: { current: AppStores | null } = { current: null };
  const requireStores = (): AppStores => {
    if (!storesRef.current) throw new Error('State stores were not registered.');
    return storesRef.current;
  };

  const patchUi = (updater: (previous: UiState) => UiState): void => {
    requireStores().ui.setState(updater);
  };

  if (options.onEngineProgress) {
    const onProgress = options.onEngineProgress;
    events.subscribe<{ id: string; bootTimeMs: number }>('kernel.engine.ready', (event) => {
      onProgress({ engineId: event.payload.id, ready: true });
    });
    events.subscribe<{ id: string; error: string }>('kernel.engine.failed', (event) => {
      onProgress({ engineId: event.payload.id, ready: false, error: event.payload.error });
    });
  }

  kernel.register({
    id: ENGINE_IDS.state,
    setup: () => {
      const state = new StateEngine();
      storesRef.current = registerAppStores(state);
      return state;
    },
  });

  kernel.register({
    id: ENGINE_IDS.theme,
    dependencies: [ENGINE_IDS.state],
    setup: (context) =>
      new ThemeEngine({
        dom: context.platform.dom,
        storage: context.platform.storage,
        mediaQuery: context.platform.mediaQuery,
        events: context.events,
        state: {
          setTheme(theme, resolvedTheme) {
            patchUi((previous) =>
              previous.theme === theme && previous.resolvedTheme === resolvedTheme
                ? previous
                : { ...previous, theme, resolvedTheme },
            );
          },
          setAccessibility(accessibility) {
            patchUi((previous) => {
              const current = previous.accessibility;
              return current.reducedMotion === accessibility.reducedMotion &&
                current.highContrast === accessibility.highContrast &&
                current.reducedTransparency === accessibility.reducedTransparency
                ? previous
                : { ...previous, accessibility };
            });
          },
        },
      }),
  });

  kernel.register({
    id: ENGINE_IDS.motion,
    dependencies: [ENGINE_IDS.state],
    setup: (context) => new MotionEngine({ platform: context.platform, events: context.events }),
  });

  kernel.register({
    id: ENGINE_IDS.interaction,
    dependencies: [ENGINE_IDS.state],
    setup: (context) =>
      new InteractionEngine({ platform: context.platform, events: context.events }),
  });

  kernel.register({
    id: ENGINE_IDS.cursor,
    dependencies: [ENGINE_IDS.interaction, ENGINE_IDS.motion],
    critical: false,
    setup: (context) =>
      new CursorEngine({
        platform: context.platform,
        events: context.events,
        motion: context.kernel.get<MotionEngine>(ENGINE_IDS.motion),
        ...(options.onEngineError
          ? { onError: (error: unknown) => options.onEngineError?.(error, ENGINE_IDS.cursor) }
          : {}),
      }),
  });

  kernel.register({
    id: ENGINE_IDS.scene,
    dependencies: [ENGINE_IDS.motion],
    critical: false,
    setup: (context) =>
      new SceneEngine({
        platform: context.platform,
        events: context.events,
        motion: context.kernel.get<MotionEngine>(ENGINE_IDS.motion),
        ...(options.onEngineError
          ? { onError: (error: unknown) => options.onEngineError?.(error, ENGINE_IDS.scene) }
          : {}),
      }),
  });

  const diagnostics = await kernel.boot();
  const stores = requireStores();

  const engines: AppEngines = {
    state: kernel.get<StateEngine>(ENGINE_IDS.state),
    theme: kernel.get<ThemeEngine>(ENGINE_IDS.theme),
    motion: kernel.get<MotionEngine>(ENGINE_IDS.motion),
    interaction: kernel.get<InteractionEngine>(ENGINE_IDS.interaction),
    cursor: kernel.tryGet<CursorEngine>(ENGINE_IDS.cursor) ?? null,
    scene: kernel.tryGet<SceneEngine>(ENGINE_IDS.scene) ?? null,
  };

  // Reflect the booted state in the UI store (idempotent if already true).
  stores.ui.setState((previous) => (previous.booted ? previous : { ...previous, booted: true }));

  const runtime = createAppRuntime({
    kernel,
    platform: options.platform,
    events,
    engines,
    stores,
  });

  return { runtime, diagnostics };
}

/** Extracts the resolved/enabled engine ids from kernel diagnostics (used by tests/diagnostics UI). */
export function availableEngineIds(diagnostics: KernelDiagnostics): string[] {
  return diagnostics.engines
    .filter((engine) => engine.status === 'running' || engine.status === 'paused')
    .map((engine) => engine.id);
}
