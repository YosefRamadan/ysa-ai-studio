import { EventBus } from '@ysa/event-engine';
import type { Platform } from '@ysa/platform';
import { DuplicateEngineError, EngineBootError, KernelError } from './errors';
import { resolveEngineOrder } from './resolver';
import type {
  EngineContext,
  EngineLifecycle,
  EngineManifest,
  EngineRecord,
  EngineStatus,
  KernelDiagnostics,
  KernelEventPayloads,
  KernelEventType,
  KernelOptions,
  KernelReader,
  KernelStatus,
} from './types';

const DEFAULT_BOOT_TIMEOUT_MS = 2000;
const AVAILABLE_STATUSES: ReadonlySet<EngineStatus> = new Set(['initialized', 'running', 'paused']);

interface EngineRecordState {
  id: string;
  version: string;
  status: EngineStatus;
  critical: boolean;
  dependencies: readonly string[];
  optionalDependencies: readonly string[];
  bootTimeMs: number | undefined;
  error: string | undefined;
}

async function runWithTimeout<T>(
  task: () => T | Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  if (timeoutMs <= 0) return await task();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([Promise.resolve().then(task), timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Kernel Orchestration System (RFC-001 + RFC-009).
 *
 * Boot pipeline:
 *   resolve DAG -> Phase 1 (setup + initialize in topological order)
 *              -> Phase 2 (start in topological order) -> RUNNING
 *
 * A critical failure rolls back every booted engine in reverse topological order.
 * A non-critical failure is isolated: the engine is marked failed and dependants
 * that strictly require it are skipped.
 */
export class Kernel implements KernelReader {
  readonly id: string;
  readonly platform: Platform;
  readonly events: EventBus;
  readonly bootTimeoutMs: number;

  private readonly manifests = new Map<string, EngineManifest>();
  private readonly instances = new Map<string, EngineLifecycle>();
  private readonly records = new Map<string, EngineRecordState>();
  private readonly onError: ((error: unknown, engineId: string) => void) | undefined;
  private order: string[] = [];
  private kernelStatus: KernelStatus = 'created';
  private totalBootTimeMs = 0;

  constructor(options: KernelOptions) {
    this.id = options.id ?? 'ysa-kernel';
    this.platform = options.platform;
    this.events = options.events ?? new EventBus();
    this.bootTimeoutMs = options.bootTimeoutMs ?? DEFAULT_BOOT_TIMEOUT_MS;
    this.onError = options.onError;
  }

  get status(): KernelStatus {
    return this.kernelStatus;
  }

  register<T extends EngineLifecycle>(manifest: EngineManifest<T>): this {
    if (this.kernelStatus !== 'created') {
      throw new KernelError(`Cannot register "${manifest.id}" after boot has started.`);
    }
    if (!manifest.id || manifest.id.trim().length === 0) {
      throw new KernelError('Engine id must be a non-empty string.');
    }
    if (this.manifests.has(manifest.id)) throw new DuplicateEngineError(manifest.id);
    this.manifests.set(manifest.id, manifest as EngineManifest);
    this.records.set(manifest.id, {
      id: manifest.id,
      version: manifest.version ?? '0.1.0',
      status: 'registered',
      critical: manifest.critical ?? true,
      dependencies: [...(manifest.dependencies ?? [])],
      optionalDependencies: [...(manifest.optionalDependencies ?? [])],
      bootTimeMs: undefined,
      error: undefined,
    });
    return this;
  }

  async boot(): Promise<KernelDiagnostics> {
    if (this.kernelStatus !== 'created') {
      throw new KernelError(`Kernel cannot boot from status "${this.kernelStatus}".`);
    }
    this.kernelStatus = 'booting';
    const bootStartedAt = this.platform.raf.now();

    try {
      this.order = resolveEngineOrder([...this.manifests.values()]);
    } catch (error) {
      this.kernelStatus = 'failed';
      this.emit('kernel.failed', { engineId: null, error: describeError(error) });
      throw error;
    }

    // Phase 1 — configuration and initialization
    for (const id of this.order) {
      const record = this.record(id);
      if (record.status !== 'registered') continue;
      const unavailable = this.findUnavailableRequiredDependency(id);
      if (unavailable) {
        await this.handleFailure(id, `Required dependency "${unavailable}" is unavailable.`, true);
        continue;
      }
      const manifest = this.manifest(id);
      const startedAt = this.platform.raf.now();
      record.status = 'initializing';
      try {
        const context: EngineContext = {
          kernel: this,
          platform: this.platform,
          events: this.events,
        };
        const instance = await runWithTimeout(
          () => manifest.setup(context),
          this.bootTimeoutMs,
          `Engine "${id}" setup`,
        );
        this.instances.set(id, instance);
        if (instance.initialize) {
          await runWithTimeout(
            () => instance.initialize?.(),
            this.bootTimeoutMs,
            `Engine "${id}" initialize`,
          );
        }
        record.status = 'initialized';
        record.bootTimeMs = this.platform.raf.now() - startedAt;
      } catch (error) {
        record.bootTimeMs = this.platform.raf.now() - startedAt;
        await this.handleFailure(id, describeError(error), false);
      }
    }

    // Phase 2 — asynchronous startup
    for (const id of this.order) {
      const record = this.record(id);
      if (record.status !== 'initialized') continue;
      const unavailable = this.findUnavailableRequiredDependency(id);
      if (unavailable) {
        await this.handleFailure(id, `Required dependency "${unavailable}" is unavailable.`, true);
        continue;
      }
      const instance = this.instances.get(id);
      record.status = 'starting';
      try {
        if (instance?.start) {
          await runWithTimeout(
            () => instance.start?.(),
            this.bootTimeoutMs,
            `Engine "${id}" start`,
          );
        }
        record.status = 'running';
        if (record.bootTimeMs === undefined) {
          record.bootTimeMs = 0;
        }
        this.emit('kernel.engine.ready', { id, bootTimeMs: record.bootTimeMs ?? 0 });
      } catch (error) {
        await this.handleFailure(id, describeError(error), false);
      }
    }

    this.totalBootTimeMs = this.platform.raf.now() - bootStartedAt;
    this.kernelStatus = 'running';
    this.emit('kernel.booted', { totalBootTimeMs: this.totalBootTimeMs, order: [...this.order] });
    return this.diagnostics();
  }

  get<T>(engineId: string): T {
    const instance = this.instances.get(engineId);
    const record = this.records.get(engineId);
    if (!instance || !record || !AVAILABLE_STATUSES.has(record.status)) {
      throw new KernelError(
        `Engine "${engineId}" is not available (status: ${record?.status ?? 'unregistered'}).`,
      );
    }
    return instance as T;
  }

  tryGet<T>(engineId: string): T | undefined {
    const instance = this.instances.get(engineId);
    const record = this.records.get(engineId);
    if (!instance || !record || !AVAILABLE_STATUSES.has(record.status)) return undefined;
    return instance as T;
  }

  has(engineId: string): boolean {
    const record = this.records.get(engineId);
    return record !== undefined && AVAILABLE_STATUSES.has(record.status);
  }

  suspend(): void {
    if (this.kernelStatus !== 'running') return;
    for (const id of this.order) {
      const record = this.record(id);
      if (record.status !== 'running') continue;
      this.instances.get(id)?.pause?.();
      record.status = 'paused';
    }
    this.kernelStatus = 'suspended';
    this.emit('kernel.suspended', { order: [...this.order] });
  }

  resume(): void {
    if (this.kernelStatus !== 'suspended') return;
    this.kernelStatus = 'running';
    for (const id of this.order) {
      const record = this.record(id);
      if (record.status !== 'paused') continue;
      this.instances.get(id)?.resume?.();
      record.status = 'running';
    }
    this.emit('kernel.resumed', { order: [...this.order] });
  }

  async shutdown(): Promise<void> {
    if (this.kernelStatus === 'disposed' || this.kernelStatus === 'stopping') return;
    if (this.kernelStatus === 'created') {
      this.kernelStatus = 'disposed';
      return;
    }
    this.kernelStatus = 'stopping';
    const teardownIds = [...this.order].reverse();
    for (const id of teardownIds) {
      const record = this.records.get(id);
      const instance = this.instances.get(id);
      if (!record || !instance) continue;
      if (record.status === 'running' || record.status === 'paused') {
        try {
          await instance.stop?.();
        } catch (error) {
          this.report(error, id);
        }
      }
      if (AVAILABLE_STATUSES.has(record.status)) {
        try {
          await instance.dispose?.();
        } catch (error) {
          this.report(error, id);
        }
        record.status = 'disposed';
      }
    }
    this.instances.clear();
    this.kernelStatus = 'disposed';
    this.emit('kernel.shutdown', { order: [...this.order] });
  }

  diagnostics(): KernelDiagnostics {
    let slowestEngineId: string | null = null;
    let slowest = -1;
    const engines: EngineRecord[] = this.order.map((id) => {
      const record = this.record(id);
      if (record.bootTimeMs !== undefined && record.bootTimeMs > slowest) {
        slowest = record.bootTimeMs;
        slowestEngineId = id;
      }
      return this.snapshotRecord(record);
    });
    return {
      status: this.kernelStatus,
      order: [...this.order],
      engines,
      totalBootTimeMs: this.kernelStatus === 'booting' ? 0 : this.totalBootTimeMs,
      slowestEngineId,
    };
  }

  /**
   * Handles an engine failure.
   * Non-critical failures are isolated and boot continues.
   * Critical failures roll back every booted engine and throw `EngineBootError`.
   */
  private async handleFailure(engineId: string, message: string, skipped: boolean): Promise<void> {
    const record = this.record(engineId);
    record.error = message;
    if (!skipped) record.status = 'failed';
    this.emit('kernel.engine.failed', { id: engineId, error: message, skipped });

    if (record.critical) {
      await this.rollback(engineId);
      this.kernelStatus = 'failed';
      this.emit('kernel.failed', { engineId, error: message });
      throw new EngineBootError(engineId, new Error(message));
    }

    if (skipped) {
      record.status = 'failed';
    } else {
      const instance = this.instances.get(engineId);
      if (instance) {
        try {
          await instance.dispose?.();
        } catch (error) {
          this.report(error, engineId);
        }
        this.instances.delete(engineId);
      }
    }
  }

  private async rollback(culpritId: string): Promise<void> {
    const reverseOrder = [...this.order].reverse();
    for (const id of reverseOrder) {
      const record = this.records.get(id);
      const instance = this.instances.get(id);
      if (!record || !instance) continue;
      const wasRunning = record.status === 'running' || record.status === 'paused';
      const wasBooted = wasRunning || record.status === 'initialized';
      const isCulprit = id === culpritId;
      if (wasRunning) {
        try {
          await instance.stop?.();
        } catch (error) {
          this.report(error, id);
        }
      }
      if (wasBooted || isCulprit) {
        try {
          await instance.dispose?.();
        } catch (error) {
          this.report(error, id);
        }
      }
      if (record.status === 'initialized' || wasRunning) record.status = 'disposed';
      this.instances.delete(id);
    }
  }

  private findUnavailableRequiredDependency(engineId: string): string | null {
    const manifest = this.manifest(engineId);
    for (const dependency of manifest.dependencies ?? []) {
      const record = this.records.get(dependency);
      if (!record) return dependency;
      if (record.status !== 'initialized' && record.status !== 'running') return dependency;
    }
    return null;
  }

  private manifest(id: string): EngineManifest {
    const manifest = this.manifests.get(id);
    if (!manifest) throw new KernelError(`Unknown engine "${id}".`);
    return manifest;
  }

  private record(id: string): EngineRecordState {
    const record = this.records.get(id);
    if (!record) throw new KernelError(`Unknown engine "${id}".`);
    return record;
  }

  private snapshotRecord(record: EngineRecordState): EngineRecord {
    return {
      id: record.id,
      version: record.version,
      status: record.status,
      critical: record.critical,
      dependencies: [...record.dependencies],
      optionalDependencies: [...record.optionalDependencies],
      ...(record.bootTimeMs !== undefined ? { bootTimeMs: record.bootTimeMs } : {}),
      ...(record.error !== undefined ? { error: record.error } : {}),
    };
  }

  private report(error: unknown, engineId: string): void {
    this.onError?.(error, engineId);
  }

  private emit<T extends KernelEventType>(type: T, payload: KernelEventPayloads[T]): void {
    this.events.emit(type, payload);
  }
}
