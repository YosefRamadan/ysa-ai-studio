export class KernelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KernelError';
  }
}

export class DuplicateEngineError extends KernelError {
  readonly engineId: string;
  constructor(engineId: string) {
    super(`Engine "${engineId}" is already registered.`);
    this.name = 'DuplicateEngineError';
    this.engineId = engineId;
  }
}

export class MissingDependencyError extends KernelError {
  readonly engineId: string;
  readonly dependencyId: string;
  constructor(engineId: string, dependencyId: string) {
    super(`Engine "${engineId}" requires "${dependencyId}", which is not registered.`);
    this.name = 'MissingDependencyError';
    this.engineId = engineId;
    this.dependencyId = dependencyId;
  }
}

export class CircularDependencyError extends KernelError {
  readonly cycle: readonly string[];
  constructor(cycle: readonly string[]) {
    super(`Circular engine dependency detected: ${cycle.join(' -> ')}`);
    this.name = 'CircularDependencyError';
    this.cycle = cycle;
  }
}

export class EngineBootError extends KernelError {
  readonly engineId: string;
  constructor(engineId: string, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(`Engine "${engineId}" failed to boot: ${detail}`);
    this.name = 'EngineBootError';
    this.engineId = engineId;
    this.cause = cause;
  }
}
