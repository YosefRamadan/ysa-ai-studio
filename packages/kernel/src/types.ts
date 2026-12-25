import type { EventBus } from '@ysa/event-engine';
import type { Platform } from '@ysa/platform';

export type EngineStatus =
  | 'registered'
  | 'initializing'
  | 'initialized'
  | 'starting'
  | 'running'
  | 'paused'
  | 'disposed'
  | 'failed'
  | 'skipped';

export type KernelStatus =
  'created' | 'booting' | 'running' | 'suspended' | 'stopping' | 'disposed' | 'failed';

/**
 * Optional lifecycle hooks implemented by every engine.
 * Hooks are invoked by the Kernel only — never by other engines.
 */
export interface EngineLifecycle {
  initialize?(): void | Promise<void>;
  start?(): void | Promise<void>;
  stop?(): void | Promise<void>;
  pause?(): void;
  resume?(): void;
  dispose?(): void | Promise<void>;
}

/** Read-only view of booted engines handed to every engine during setup. */
export interface KernelReader {
  get<T>(engineId: string): T;
  tryGet<T>(engineId: string): T | undefined;
  has(engineId: string): boolean;
}

export interface EngineContext {
  readonly kernel: KernelReader;
  readonly platform: Platform;
  readonly events: EventBus;
}

export interface EngineManifest<T extends EngineLifecycle = EngineLifecycle> {
  readonly id: string;
  readonly version?: string;
  /** Required engine ids. A missing required dependency aborts resolution. */
  readonly dependencies?: readonly string[];
  /** Optional engine ids. Missing optional dependencies are ignored. */
  readonly optionalDependencies?: readonly string[];
  /** Defaults to `true`. A non-critical failure degrades gracefully instead of aborting boot. */
  readonly critical?: boolean;
  setup(context: EngineContext): T | Promise<T>;
}

export interface EngineRecord {
  readonly id: string;
  readonly version: string;
  readonly status: EngineStatus;
  readonly critical: boolean;
  readonly dependencies: readonly string[];
  readonly optionalDependencies: readonly string[];
  readonly bootTimeMs?: number;
  readonly error?: string;
}

export interface KernelDiagnostics {
  readonly status: KernelStatus;
  readonly order: readonly string[];
  readonly engines: readonly EngineRecord[];
  readonly totalBootTimeMs: number;
  readonly slowestEngineId: string | null;
}

export interface KernelOptions {
  readonly platform: Platform;
  readonly events?: EventBus;
  readonly id?: string;
  /** Per-hook timeout in milliseconds. Defaults to 2000 (RFC-001). */
  readonly bootTimeoutMs?: number;
  readonly onError?: (error: unknown, engineId: string) => void;
}

export interface KernelEventPayloads {
  'kernel.engine.ready': { readonly id: string; readonly bootTimeMs: number };
  'kernel.engine.failed': {
    readonly id: string;
    readonly error: string;
    readonly skipped: boolean;
  };
  'kernel.booted': { readonly totalBootTimeMs: number; readonly order: readonly string[] };
  'kernel.failed': { readonly engineId: string | null; readonly error: string };
  'kernel.suspended': { readonly order: readonly string[] };
  'kernel.resumed': { readonly order: readonly string[] };
  'kernel.shutdown': { readonly order: readonly string[] };
}

export type KernelEventType = keyof KernelEventPayloads;
