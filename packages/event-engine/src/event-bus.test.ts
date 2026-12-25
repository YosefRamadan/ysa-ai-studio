import { describe, expect, it, vi } from 'vitest';
import { EventBus, EventPriority } from './event-bus';

describe('EventBus', () => {
  it('dispatches to subscribers ordered by priority, then FIFO', () => {
    const bus = new EventBus();
    const calls: string[] = [];
    bus.subscribe('test.event', () => calls.push('normal-1'));
    bus.subscribe('test.event', () => calls.push('low'), { priority: EventPriority.Low });
    bus.subscribe('test.event', () => calls.push('critical'), { priority: EventPriority.Critical });
    bus.subscribe('test.event', () => calls.push('normal-2'));
    bus.subscribe('test.event', () => calls.push('high'), { priority: EventPriority.High });

    bus.emit('test.event', { value: 1 });

    expect(calls).toEqual(['critical', 'high', 'normal-1', 'normal-2', 'low']);
  });

  it('supports exact, single-segment and trailing descendant wildcards', () => {
    const bus = new EventBus();
    const seen: string[] = [];
    bus.subscribe('theme.changed', (event) => seen.push(`exact:${event.type}`));
    bus.subscribe('theme.*', (event) => seen.push(`trailing:${event.type}`));
    bus.subscribe('a.*.c', (event) => seen.push(`middle:${event.type}`));
    bus.subscribe('*', (event) => seen.push(`all:${event.type}`));

    bus.emit('theme.changed');
    bus.emit('theme.palette.updated');
    bus.emit('a.b.c');
    bus.emit('a.b.d');

    expect(seen).toEqual([
      'exact:theme.changed',
      'trailing:theme.changed',
      'all:theme.changed',
      'trailing:theme.palette.updated',
      'all:theme.palette.updated',
      'middle:a.b.c',
      'all:a.b.c',
      'all:a.b.d',
    ]);
  });

  it('freezes events and payloads so subscribers cannot mutate them', () => {
    const bus = new EventBus();
    const payload = { nested: { count: 1 }, list: [1, 2] };
    let received: unknown;
    bus.subscribe('immutable', (event) => {
      received = event;
      expect(Object.isFrozen(event)).toBe(true);
      expect(Object.isFrozen(event.payload)).toBe(true);
      expect(Object.isFrozen((event.payload as typeof payload).nested)).toBe(true);
      expect(Object.isFrozen((event.payload as typeof payload).list)).toBe(true);
    });

    bus.emit('immutable', payload);

    expect(received).toBeDefined();
  });

  it('unsubscribes and supports once and namespace cleanup', () => {
    const bus = new EventBus();
    const fn = vi.fn();
    const off = bus.subscribe('x', fn);
    off();
    off();
    bus.emit('x');
    expect(fn).not.toHaveBeenCalled();

    const onceFn = vi.fn();
    bus.once('y', onceFn);
    bus.emit('y');
    bus.emit('y');
    expect(onceFn).toHaveBeenCalledTimes(1);

    const namespaced = vi.fn();
    const survivor = vi.fn();
    bus.subscribe('z', namespaced, { namespace: 'widget' });
    bus.subscribe('z', survivor, { namespace: 'other' });
    expect(bus.clearNamespace('widget')).toBe(1);
    bus.emit('z');
    expect(namespaced).not.toHaveBeenCalled();
    expect(survivor).toHaveBeenCalledTimes(1);
  });

  it('queues events while paused and flushes them in order on resume', () => {
    const bus = new EventBus();
    const calls: number[] = [];
    bus.subscribe<number>('tick', (event) => calls.push(event.payload));
    bus.pause();
    bus.emit('tick', 1);
    bus.emit('tick', 2);
    expect(calls).toEqual([]);
    expect(bus.diagnostics().queued).toBe(2);
    bus.resume();
    expect(calls).toEqual([1, 2]);
    expect(bus.diagnostics().queued).toBe(0);
  });

  it('drops events beyond the queue limit while paused', () => {
    const bus = new EventBus({ queueLimit: 2 });
    bus.pause();
    bus.emit('a');
    bus.emit('b');
    bus.emit('c');
    expect(bus.diagnostics().dropped).toBe(1);
    expect(bus.diagnostics().queued).toBe(2);
  });

  it('isolates subscriber errors and reports them', () => {
    const onError = vi.fn();
    const bus = new EventBus({ onError });
    const healthy = vi.fn();
    bus.subscribe('boom', () => {
      throw new Error('subscriber failed');
    });
    bus.subscribe('boom', healthy);

    expect(() => bus.emit('boom')).not.toThrow();
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(bus.diagnostics().subscriberErrors).toBe(1);
  });

  it('supports stopPropagation without mutating the frozen event', () => {
    const bus = new EventBus();
    const second = vi.fn();
    bus.subscribe('halt', (event) => event.stopPropagation(), {
      priority: EventPriority.High,
    });
    bus.subscribe('halt', second);
    bus.emit('halt');
    expect(second).not.toHaveBeenCalled();
  });

  it('remembers recent events within the history limit and tracks timings', () => {
    let time = 0;
    const bus = new EventBus({ historyLimit: 3, now: () => time });
    bus.subscribe('slow', () => {
      time += 20;
    });
    bus.emit('one');
    bus.emit('slow');
    bus.emit('two');
    bus.emit('three');

    expect(bus.getHistory().map((event) => event.type)).toEqual(['slow', 'two', 'three']);
    const diagnostics = bus.diagnostics();
    expect(diagnostics.emitted).toBe(4);
    expect(diagnostics.slowSubscribers).toBe(1);
    expect(diagnostics.historySize).toBe(3);
    expect(diagnostics.averageDispatchMs).toBeGreaterThan(0);
  });

  it('keeps dispatching safely when a subscriber unsubscribes another mid-flight', () => {
    const bus = new EventBus();
    const second = vi.fn();
    const handles: { second?: () => void } = {};
    bus.subscribe('order', () => handles.second?.(), { priority: EventPriority.High });
    handles.second = bus.subscribe('order', second);
    bus.emit('order');
    expect(second).not.toHaveBeenCalled();
  });
});
