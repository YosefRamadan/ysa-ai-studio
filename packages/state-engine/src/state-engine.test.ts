import { describe, expect, it, vi } from 'vitest';
import { StateEngine } from './state-engine';

interface CounterState {
  count: number;
  label: string;
}

describe('StateEngine', () => {
  it('registers namespaced stores and exposes immutable snapshots', () => {
    const engine = new StateEngine();
    const store = engine.registerStore<CounterState>('counter', { count: 0, label: 'clicks' });

    expect(engine.hasStore('counter')).toBe(true);
    expect(Object.isFrozen(store.getState())).toBe(true);
    expect(engine.snapshot()).toEqual({ counter: { count: 0, label: 'clicks' } });
    expect(() => engine.registerStore('counter', { count: 0, label: 'again' })).toThrow(
      /already registered/,
    );
    expect(() => engine.getStore('missing')).toThrow(/not registered/);
  });

  it('notifies subscribers with next and previous state for real changes only', () => {
    const engine = new StateEngine();
    const store = engine.registerStore<CounterState>('counter', { count: 0, label: 'clicks' });
    const listener = vi.fn();
    store.subscribe(listener);

    store.setState((previous) => ({ ...previous, count: previous.count + 1 }));
    store.setState((previous) => previous);
    store.setState(store.getState());

    expect(listener).toHaveBeenCalledTimes(1);
    const [next, previous] = listener.mock.calls[0] as [CounterState, CounterState];
    expect(next).toEqual({ count: 1, label: 'clicks' });
    expect(previous).toEqual({ count: 0, label: 'clicks' });
    expect(engine.stats()).toEqual({ stores: 1, updates: 1, listenerErrors: 0 });
  });

  it('unsubscribes listeners and supports unsubscribing during notification', () => {
    const engine = new StateEngine();
    const store = engine.registerStore('mode', { value: 0 });
    const second = vi.fn();
    const handles: { second?: () => void } = {};
    const first = vi.fn(() => handles.second?.());
    const offFirst = store.subscribe(first);
    handles.second = store.subscribe(second);

    store.setState({ value: 1 });
    store.setState({ value: 2 });

    expect(first).toHaveBeenCalledTimes(2);
    expect(second).not.toHaveBeenCalled();
    expect(store.listenerCount()).toBe(1);
    offFirst();
    expect(store.listenerCount()).toBe(0);
  });

  it('isolates listener errors so every subscriber still receives the update', () => {
    const engine = new StateEngine();
    const store = engine.registerStore('safe', { value: 0 });
    const healthy = vi.fn();
    store.subscribe(() => {
      throw new Error('listener exploded');
    });
    store.subscribe(healthy);

    expect(() => store.setState({ value: 1 })).not.toThrow();
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(engine.stats().listenerErrors).toBe(1);
  });

  it('disposes every store and clears listeners', () => {
    const engine = new StateEngine();
    const store = engine.registerStore('temp', { value: 0 });
    const listener = vi.fn();
    store.subscribe(listener);

    engine.dispose();

    expect(engine.hasStore('temp')).toBe(false);
    expect(store.listenerCount()).toBe(0);
    store.setState({ value: 1 });
    expect(listener).not.toHaveBeenCalled();
  });
});
