import { SceneTransitionError } from './types';
import type { SceneContext, SceneFrame, SceneLayer, SceneStatus } from './types';
import type { ViewportSize } from '@ysa/platform';

/**
 * BaseScene (RFC-003 آ§3.2) â€” strict lifecycle state machine.
 *
 *   Uninitialized -> Initialized -> Mounted -> Active <-> Paused
 *                                              |          |
 *                                              +-- Deactivated (Mounted)
 *   any state -> Disposed
 *
 * Transitions are driven by the Scene Engine only. Subclasses implement the
 * protected hooks and never change their own status.
 */
export abstract class BaseScene {
  abstract readonly id: string;
  abstract readonly layer: SceneLayer;

  private currentStatus: SceneStatus = 'uninitialized';
  private activeContext: SceneContext | null = null;
  private lastError: string | undefined;

  get status(): SceneStatus {
    return this.currentStatus;
  }

  get error(): string | undefined {
    return this.lastError;
  }

  initialize(context: SceneContext): void {
    if (this.currentStatus !== 'uninitialized') {
      throw new SceneTransitionError(this.id, this.currentStatus, 'initialize');
    }
    this.activeContext = context;
    try {
      this.onInitialize(context);
    } catch (error) {
      this.currentStatus = 'failed';
      this.lastError = describe(error);
      throw error;
    }
    this.currentStatus = 'initialized';
  }

  mount(): void {
    this.assertStatus('initialized', 'mount');
    this.onMount();
    this.currentStatus = 'mounted';
  }

  activate(): void {
    this.assertStatus('mounted', 'activate');
    this.onActivate();
    this.currentStatus = 'active';
  }

  deactivate(): void {
    this.assertStatus('active', 'deactivate');
    this.onDeactivate();
    this.currentStatus = 'mounted';
  }

  pause(): void {
    this.assertStatus('active', 'pause');
    this.onPause();
    this.currentStatus = 'paused';
  }

  resume(): void {
    this.assertStatus('paused', 'resume');
    this.onResume();
    this.currentStatus = 'active';
  }

  /** Calls the frame hook only while the scene is active. */
  frame(frame: SceneFrame): void {
    if (this.currentStatus !== 'active') return;
    this.onFrame(frame);
  }

  /** Forwards viewport size changes to the scene. */
  resize(size: ViewportSize): void {
    this.onResize(size);
  }

  /** Disposes from any non-disposed state; idempotent. */
  dispose(): void {
    if (this.currentStatus === 'disposed') return;
    if (this.currentStatus === 'active') {
      try {
        this.onDeactivate();
      } catch {
        // Disposal must always complete.
      }
    }
    try {
      this.onDispose();
    } finally {
      this.activeContext = null;
      this.currentStatus = 'disposed';
    }
  }

  protected get sceneContext(): SceneContext {
    if (!this.activeContext) {
      throw new Error(`Scene "${this.id}" has no context before initialize().`);
    }
    return this.activeContext;
  }

  private assertStatus(expected: SceneStatus, action: string): void {
    if (this.currentStatus !== expected) {
      throw new SceneTransitionError(this.id, this.currentStatus, action);
    }
  }

  protected onInitialize(_context: SceneContext): void {
    // optional
  }

  protected onMount(): void {
    // optional
  }

  protected onActivate(): void {
    // optional
  }

  protected onDeactivate(): void {
    // optional
  }

  protected onPause(): void {
    // optional
  }

  protected onResume(): void {
    // optional
  }

  protected onFrame(_frame: SceneFrame): void {
    // optional
  }

  protected onResize(_size: ViewportSize): void {
    // optional
  }

  protected onDispose(): void {
    // optional
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
