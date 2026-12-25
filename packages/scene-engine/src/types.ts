import type { EventBus } from '@ysa/event-engine';
import type { MotionEngine } from '@ysa/motion-engine';
import type { Platform, Unsubscribe, ViewportSize } from '@ysa/platform';

export type SceneLayer = 'background' | 'world' | 'effects' | 'ui' | 'overlay' | 'debug';

export const SCENE_LAYER_ORDER: Readonly<Record<SceneLayer, number>> = Object.freeze({
  background: 0,
  world: 1,
  effects: 2,
  ui: 3,
  overlay: 4,
  debug: 5,
});

export type SceneStatus =
  'uninitialized' | 'initialized' | 'mounted' | 'active' | 'paused' | 'disposed' | 'failed';

export interface SceneFrame {
  /** Clamped frame delta in milliseconds. */
  readonly deltaMs: number;
  /** Milliseconds accumulated while the engine loop has been running. */
  readonly elapsedMs: number;
}

/**
 * Composed, minimal context handed to every scene (RFC-003 §3.5).
 * Scenes never touch host globals; everything flows through this object.
 */
export interface SceneContext {
  readonly events: EventBus;
  readonly getViewport: () => ViewportSize;
  readonly getReducedMotion: () => boolean;
  readonly subscribeReducedMotion: (listener: (reduced: boolean) => void) => Unsubscribe;
}

export interface SceneRecord {
  readonly id: string;
  readonly layer: SceneLayer;
  readonly status: SceneStatus;
  readonly error?: string;
}

export interface SceneDiagnostics {
  readonly status: 'idle' | 'running' | 'suspended' | 'disposed';
  readonly scenes: readonly SceneRecord[];
  readonly fps: number;
  readonly elapsedMs: number;
}

export const SCENE_EVENTS = Object.freeze({
  registered: 'scene.registered',
  activated: 'scene.activated',
  paused: 'scene.paused',
  resumed: 'scene.resumed',
  failed: 'scene.failed',
  removed: 'scene.removed',
} as const);

export class SceneTransitionError extends Error {
  constructor(sceneId: string, from: SceneStatus, action: string) {
    super(`Scene "${sceneId}" cannot ${action} from status "${from}".`);
    this.name = 'SceneTransitionError';
  }
}

export interface SceneEventsPort {
  emit(type: string, payload?: unknown): void;
}

export interface SceneEngineOptions {
  readonly platform: Platform;
  readonly motion: MotionEngine;
  readonly events: EventBus;
  readonly onError?: (error: unknown, sceneId: string) => void;
}
