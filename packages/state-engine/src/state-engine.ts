/**
 * State Engine (RFC-005).
 *
 * Scope implemented in this slice:
 *  - namespaced stores with immutable snapshots (shallow-frozen state objects)
 *  - explicit mutations through `setState` (value or updater)
 *  - synchronous, isolated subscriber notification
 *  - diagnostics
 *
 * Deferred until a real consumer requires them (see docs/IMPLEMENTATION_STATUS.md):
 *  - middleware pipeline, transactions/rollback, history (undo/redo),
 *    persistence adapters, computed stores, dependency graph.
 */

export type StateListener<S> = (state: Readonly<S>, previous: Readonly<S>) => void;

export type StateUpdater<S> = S | ((previous: Readonly<S>) => S);

export interface StateStore<S> {
  readonly name: string;
  getState(): Readonly<S>;
  setState(updater: StateUpdater<S>): void;
  subscribe(listener: StateListener<S>): () => void;
  listenerCount(): number;
}

export interface StateEngineStats {
  readonly stores: number;
  readonly updates: number;
  readonly listenerErrors: number;
}

function freezeState<T>(value: T): T {
  return value !== null && typeof value === 'object' ? Object.freeze(value) : value;
}

interface InternalStore {
  readonly name: string;
  readonly listenerCount: () => number;
  readonly snapshot: () => unknown;
  readonly dispose: () => void;
}

class StoreImpl<S> implements StateStore<S>, InternalStore {
  readonly name: string;
  private state: Readonly<S>;
  private readonly listeners = new Set<StateListener<S>>();

  constructor(
    name: string,
    initialState: S,
    private readonly onUpdate: () => void,
    private readonly onListenerError: (error: unknown) => void,
  ) {
    this.name = name;
    this.state = freezeState(initialState) as Readonly<S>;
  }

  getState(): Readonly<S> {
    return this.state;
  }

  setState(updater: StateUpdater<S>): void {
    const previous = this.state;
    const candidate =
      typeof updater === 'function' ? (updater as (previous: Readonly<S>) => S)(previous) : updater;
    if (Object.is(candidate, previous)) return;
    this.state = freezeState(candidate) as Readonly<S>;
    this.onUpdate();
    for (const listener of [...this.listeners]) {
      if (!this.listeners.has(listener)) continue;
      try {
        listener(this.state, previous);
      } catch (error) {
        this.onListenerError(error);
      }
    }
  }

  subscribe(listener: StateListener<S>): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  listenerCount(): number {
    return this.listeners.size;
  }

  snapshot(): unknown {
    return this.state;
  }

  dispose(): void {
    this.listeners.clear();
  }
}

export class StateEngine {
  private readonly stores = new Map<string, StoreImpl<unknown> & InternalStore>();
  private updates = 0;
  private listenerErrors = 0;

  registerStore<S>(name: string, initialState: S): StateStore<S> {
    if (this.stores.has(name)) {
      throw new Error(`State store "${name}" is already registered.`);
    }
    const store = new StoreImpl<S>(
      name,
      initialState,
      () => {
        this.updates += 1;
      },
      () => {
        this.listenerErrors += 1;
      },
    );
    this.stores.set(name, store as unknown as StoreImpl<unknown> & InternalStore);
    return store;
  }

  getStore<S>(name: string): StateStore<S> {
    const store = this.stores.get(name);
    if (!store) throw new Error(`State store "${name}" is not registered.`);
    return store as unknown as StateStore<S>;
  }

  hasStore(name: string): boolean {
    return this.stores.has(name);
  }

  snapshot(): Readonly<Record<string, unknown>> {
    const result: Record<string, unknown> = {};
    for (const [name, store] of this.stores) result[name] = store.snapshot();
    return Object.freeze(result);
  }

  stats(): StateEngineStats {
    return {
      stores: this.stores.size,
      updates: this.updates,
      listenerErrors: this.listenerErrors,
    };
  }

  dispose(): void {
    for (const store of this.stores.values()) store.dispose();
    this.stores.clear();
  }
}
