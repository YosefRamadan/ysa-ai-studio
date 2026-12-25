import type { Unsubscribe } from '@ysa/platform';
import type { MotionEngine, MotionHandle } from '@ysa/motion-engine';
import type { BaseScene } from './BaseScene';
import { SCENE_EVENTS, SCENE_LAYER_ORDER as LAYER_ORDER } from './types';
import type {
  SceneContext,
  SceneDiagnostics,
  SceneEngineOptions,
  SceneFrame,
  SceneRecord,
} from './types';

interface Entry {
  readonly scene: BaseScene;
  readonly order: number;
}

/**
 * Scene Engine (RFC-003) — implemented slice:
 *  - deterministic layer-ordered frame pipeline
 *  - strict BaseScene lifecycle orchestration
 *  - loop runs on the shared Motion Engine (single RAF for the whole platform)
 *  - loop stops when no scene is active or the engine/scenes are paused
 *  - per-scene pause/resume (e.g. hero scrolled out of view)
 *  - viewport resize forwarding, error isolation, diagnostics
 *
 * Deferred: WebGPU/Canvas2D adapters, asset pipeline, scene graph/cameras,
 * render-target resource sharing (see docs/IMPLEMENTATION_STATUS.md).
 */
export class SceneEngine {
  private readonly motion: MotionEngine;
  private readonly events: SceneEngineOptions['events'];
  private readonly platform: SceneEngineOptions['platform'];
  private readonly onError: ((error: unknown, sceneId: string) => void) | undefined;
  private readonly scenes = new Map<string, Entry>();
  private readonly unsubscribes: Unsubscribe[] = [];
  private readonly suspendedByEngine = new Set<string>();
  private readonly context: SceneContext;

  private sequence = 0;
  private engineStatus: SceneDiagnostics['status'] = 'idle';
  private loopHandle: MotionHandle | null = null;
  private elapsedMs = 0;
  private initialized = false;

  constructor(options: SceneEngineOptions) {
    this.motion = options.motion;
    this.events = options.events;
    this.platform = options.platform;
    this.onError = options.onError;
    this.context = Object.freeze({
      events: options.events,
      getViewport: () => this.platform.viewport.getSize(),
      getReducedMotion: () => this.motion.reducedMotion,
      subscribeReducedMotion: (listener: (reduced: boolean) => void) =>
        this.motion.subscribeReducedMotion(listener),
    });
  }

  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.unsubscribes.push(
      this.platform.viewport.subscribe((size) => {
        for (const { scene } of this.orderedScenes()) {
          if (
            scene.status === 'mounted' ||
            scene.status === 'active' ||
            scene.status === 'paused'
          ) {
            scene.resize(size);
          }
        }
      }),
    );
    // The Motion Engine cancels infinite animations under reduced motion.
    // Drop the stale handle and reschedule the loop if the preference clears.
    this.unsubscribes.push(
      this.motion.subscribeReducedMotion((reduced) => {
        if (reduced) {
          this.releaseLoop();
        } else {
          this.syncLoop();
        }
      }),
    );
  }

  start(): void {
    if (this.engineStatus === 'running') return;
    this.engineStatus = 'running';
    for (const entry of this.orderedScenes()) this.bringUp(entry.scene);
    this.syncLoop();
  }

  /**
   * Registers a scene. When the engine is running (or suspended while the tab
   * is hidden) the scene is initialized, mounted and activated immediately
   * (used by React islands that mount after boot). While suspended, the render
   * loop stays released until `resume()` runs; a scene registered during that
   * gap must not be left un-brought-up, or it would never render afterwards.
   */
  register(scene: BaseScene): () => void {
    if (this.scenes.has(scene.id)) {
      throw new Error(`Scene "${scene.id}" is already registered.`);
    }
    const entry: Entry = { scene, order: (this.sequence += 1) };
    this.scenes.set(scene.id, entry);
    this.events.emit(SCENE_EVENTS.registered, { id: scene.id, layer: scene.layer });
    if (this.engineStatus === 'running' || this.engineStatus === 'suspended') {
      this.bringUp(scene);
      this.syncLoop();
    }
    return () => this.remove(scene.id);
  }

  remove(id: string): void {
    const entry = this.scenes.get(id);
    if (!entry) return;
    this.scenes.delete(id);
    this.suspendedByEngine.delete(id);
    const { scene } = entry;
    try {
      if (scene.status === 'active') scene.deactivate();
      scene.dispose();
    } catch (error) {
      this.report(error, id);
    }
    this.events.emit(SCENE_EVENTS.removed, { id });
    this.syncLoop();
  }

  /** Pauses or resumes a single scene (for example when it scrolls off screen). */
  setSceneActive(id: string, active: boolean): void {
    const entry = this.scenes.get(id);
    if (!entry) return;
    const { scene } = entry;
    try {
      if (active && scene.status === 'paused') {
        scene.resume();
        this.suspendedByEngine.delete(id);
        this.events.emit(SCENE_EVENTS.resumed, { id });
      } else if (!active && scene.status === 'active') {
        scene.pause();
        this.events.emit(SCENE_EVENTS.paused, { id });
      }
    } catch (error) {
      this.report(error, id);
    }
    this.syncLoop();
  }

  /** Kernel suspend: pauses active scenes and releases the loop. */
  pause(): void {
    if (this.engineStatus !== 'running') return;
    this.engineStatus = 'suspended';
    for (const { scene } of this.orderedScenes()) {
      if (scene.status === 'active') {
        try {
          scene.pause();
          this.suspendedByEngine.add(scene.id);
        } catch (error) {
          this.report(error, scene.id);
        }
      }
    }
    this.releaseLoop();
  }

  /** Kernel resume: reactivates scenes paused by the suspend. */
  resume(): void {
    if (this.engineStatus !== 'suspended') return;
    this.engineStatus = 'running';
    for (const id of [...this.suspendedByEngine]) {
      const entry = this.scenes.get(id);
      if (entry?.scene.status === 'paused') {
        try {
          entry.scene.resume();
        } catch (error) {
          this.report(error, id);
        }
      }
    }
    this.suspendedByEngine.clear();
    this.syncLoop();
  }

  dispose(): void {
    this.releaseLoop();
    for (const unsubscribe of this.unsubscribes) unsubscribe();
    this.unsubscribes.length = 0;
    for (const { scene } of [...this.orderedScenes()].reverse()) {
      try {
        if (scene.status === 'active') scene.deactivate();
        scene.dispose();
      } catch (error) {
        this.report(error, scene.id);
      }
    }
    this.scenes.clear();
    this.suspendedByEngine.clear();
    this.engineStatus = 'disposed';
    this.initialized = false;
  }

  getScene(id: string): BaseScene | undefined {
    return this.scenes.get(id)?.scene;
  }

  diagnostics(): SceneDiagnostics {
    const scenes: SceneRecord[] = this.orderedScenes().map(({ scene }) => ({
      id: scene.id,
      layer: scene.layer,
      status: scene.status,
      ...(scene.error !== undefined ? { error: scene.error } : {}),
    }));
    return {
      status: this.engineStatus,
      scenes,
      fps: this.motion.stats().fps,
      elapsedMs: this.elapsedMs,
    };
  }

  private bringUp(scene: BaseScene): void {
    try {
      if (scene.status === 'uninitialized') scene.initialize(this.context);
      if (scene.status === 'initialized') scene.mount();
      if (scene.status === 'mounted') {
        scene.activate();
        this.events.emit(SCENE_EVENTS.activated, { id: scene.id, layer: scene.layer });
      }
    } catch (error) {
      this.report(error, scene.id);
      try {
        if (scene.status !== 'uninitialized') scene.dispose();
      } catch {
        // ignore secondary disposal errors
      }
    }
  }

  private orderedScenes(): Entry[] {
    // Map iteration order is insertion order; Array.prototype.sort is stable.
    return [...this.scenes.values()].sort(
      (a, b) => LAYER_ORDER[a.scene.layer] - LAYER_ORDER[b.scene.layer] || a.order - b.order,
    );
  }

  private hasActiveScene(): boolean {
    for (const { scene } of this.scenes.values()) {
      if (scene.status === 'active') return true;
    }
    return false;
  }

  private syncLoop(): void {
    if (this.engineStatus !== 'running' || this.motion.reducedMotion || !this.hasActiveScene()) {
      this.releaseLoop();
      return;
    }
    this.ensureLoop();
  }

  private ensureLoop(): void {
    if (this.loopHandle) return;
    this.loopHandle = this.motion.schedule({
      priority: 'normal',
      infinite: true,
      step: (deltaMs) => {
        this.tick(deltaMs);
        return true;
      },
      finish: () => undefined,
      cancel: () => undefined,
    });
  }

  private releaseLoop(): void {
    if (!this.loopHandle) return;
    const handle = this.loopHandle;
    this.loopHandle = null;
    handle.cancel();
  }

  private tick(deltaMs: number): void {
    if (this.engineStatus !== 'running') return;
    this.elapsedMs += deltaMs;
    const frame: SceneFrame = { deltaMs, elapsedMs: this.elapsedMs };
    for (const { scene } of this.orderedScenes()) {
      if (scene.status !== 'active') continue;
      try {
        scene.frame(frame);
      } catch (error) {
        this.report(error, scene.id);
        // Stop rendering the faulty scene instead of throwing every frame.
        try {
          scene.deactivate();
        } catch {
          // ignore
        }
        this.syncLoopAfterFailure();
      }
    }
  }

  private syncLoopAfterFailure(): void {
    if (!this.hasActiveScene() && this.loopHandle) {
      // Loop will observe the empty active set on the next frame; releasing now
      // keeps pendingFrames deterministic.
      this.releaseLoop();
    }
  }

  private report(error: unknown, sceneId: string): void {
    const message = error instanceof Error ? error.message : String(error);
    this.events.emit(SCENE_EVENTS.failed, { id: sceneId, error: message });
    this.onError?.(error, sceneId);
  }
}
