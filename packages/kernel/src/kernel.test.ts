import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@ysa/event-engine';
import { createTestPlatform } from '@ysa/platform';
import {
  CircularDependencyError,
  DuplicateEngineError,
  EngineBootError,
  Kernel,
  KernelError,
  MissingDependencyError,
  resolveEngineOrder,
} from './index';
import type { EngineLifecycle, EngineManifest } from './index';

function lifecycle(
  log: string[],
  id: string,
  hooks: Partial<EngineLifecycle> = {},
): EngineLifecycle {
  return {
    initialize: () => {
      log.push(`init:${id}`);
    },
    start: () => {
      log.push(`start:${id}`);
    },
    stop: () => {
      log.push(`stop:${id}`);
    },
    dispose: () => {
      log.push(`dispose:${id}`);
    },
    ...hooks,
  };
}

describe('resolveEngineOrder', () => {
  it('orders dependencies before dependants and ignores absent optional dependencies', () => {
    const manifests: EngineManifest[] = [
      { id: 'cursor', dependencies: ['interaction', 'motion'], setup: () => ({}) },
      { id: 'interaction', dependencies: ['events'], setup: () => ({}) },
      { id: 'events', optionalDependencies: ['telemetry'], setup: () => ({}) },
      { id: 'motion', dependencies: ['events'], setup: () => ({}) },
      { id: 'theme', setup: () => ({}) },
    ];

    const order = resolveEngineOrder(manifests);

    expect(order.indexOf('events')).toBeLessThan(order.indexOf('motion'));
    expect(order.indexOf('motion')).toBeLessThan(order.indexOf('cursor'));
    expect(order.indexOf('interaction')).toBeLessThan(order.indexOf('cursor'));
    expect(order).toEqual(['events', 'interaction', 'motion', 'cursor', 'theme']);
  });

  it('is independent of registration order', () => {
    const definitions: EngineManifest[] = [
      { id: 'c', dependencies: ['b'], setup: () => ({}) },
      { id: 'b', dependencies: ['a'], setup: () => ({}) },
      { id: 'a', setup: () => ({}) },
      { id: 'z', dependencies: ['a'], setup: () => ({}) },
    ];
    const forward = resolveEngineOrder(definitions);
    const reversed = resolveEngineOrder([...definitions].reverse());
    expect(reversed).toEqual(forward);
  });

  it('orders present optional dependencies before their dependant', () => {
    const order = resolveEngineOrder([
      { id: 'a', optionalDependencies: ['z'], setup: () => ({}) },
      { id: 'z', setup: () => ({}) },
    ]);
    expect(order).toEqual(['z', 'a']);
  });

  it('rejects missing required dependencies', () => {
    expect(() =>
      resolveEngineOrder([{ id: 'a', dependencies: ['ghost'], setup: () => ({}) }]),
    ).toThrow(MissingDependencyError);
  });

  it('rejects circular dependencies and reports the cycle', () => {
    try {
      resolveEngineOrder([
        { id: 'a', dependencies: ['b'], setup: () => ({}) },
        { id: 'b', dependencies: ['c'], setup: () => ({}) },
        { id: 'c', dependencies: ['a'], setup: () => ({}) },
      ]);
      expect.unreachable('cycle should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(CircularDependencyError);
      expect((error as CircularDependencyError).cycle).toEqual(['a', 'b', 'c', 'a']);
    }
  });

  it('rejects duplicate engine ids', () => {
    expect(() =>
      resolveEngineOrder([
        { id: 'a', setup: () => ({}) },
        { id: 'a', setup: () => ({}) },
      ]),
    ).toThrow(DuplicateEngineError);
  });
});

describe('Kernel', () => {
  it('boots engines in two deterministic phases and exposes booted services', async () => {
    const log: string[] = [];
    const { platform } = createTestPlatform();
    const events = new EventBus();
    const kernel = new Kernel({ platform, events });
    let observedAlpha: unknown;

    kernel.register({
      id: 'alpha',
      setup: () => ({ ...lifecycle(log, 'alpha'), value: 42 }),
    });
    kernel.register({
      id: 'beta',
      dependencies: ['alpha'],
      setup: (context) => {
        observedAlpha = context.kernel.get<{ value: number }>('alpha').value;
        return lifecycle(log, 'beta');
      },
    });

    const readyEvents: string[] = [];
    events.subscribe('kernel.engine.ready', (event) => {
      readyEvents.push((event.payload as { id: string }).id);
    });

    const diagnostics = await kernel.boot();

    expect(log).toEqual(['init:alpha', 'init:beta', 'start:alpha', 'start:beta']);
    expect(observedAlpha).toBe(42);
    expect(kernel.status).toBe('running');
    expect(diagnostics.status).toBe('running');
    expect(diagnostics.order).toEqual(['alpha', 'beta']);
    expect(readyEvents).toEqual(['alpha', 'beta']);
    expect(kernel.get<{ value: number }>('alpha').value).toBe(42);
    expect(events.getHistory().some((event) => event.type === 'kernel.booted')).toBe(true);
  });

  it('rejects duplicate registration, late registration and pre-boot access', async () => {
    const { platform } = createTestPlatform();
    const kernel = new Kernel({ platform });
    kernel.register({ id: 'a', setup: () => lifecycle([], 'a') });

    expect(() => kernel.register({ id: 'a', setup: () => ({}) })).toThrow(DuplicateEngineError);
    expect(() => kernel.get('a')).toThrow(KernelError);

    await kernel.boot();
    expect(() => kernel.register({ id: 'late', setup: () => ({}) })).toThrow(KernelError);
    expect(kernel.tryGet('missing')).toBeUndefined();
    expect(kernel.has('missing')).toBe(false);
  });

  it('degrades gracefully when a non-critical engine fails and skips its dependants', async () => {
    const log: string[] = [];
    const { platform } = createTestPlatform();
    const events = new EventBus();
    const onError = vi.fn();
    const kernel = new Kernel({ platform, events, onError });

    kernel.register({ id: 'core', setup: () => lifecycle(log, 'core') });
    kernel.register({
      id: 'particles',
      critical: false,
      setup: () => {
        throw new Error('no GPU');
      },
    });
    kernel.register({
      id: 'effects',
      critical: false,
      dependencies: ['particles'],
      setup: () => lifecycle(log, 'effects'),
    });
    kernel.register({
      id: 'cursor',
      dependencies: ['core'],
      setup: () => lifecycle(log, 'cursor'),
    });

    const diagnostics = await kernel.boot();
    const status = Object.fromEntries(diagnostics.engines.map((engine) => [engine.id, engine]));

    expect(kernel.status).toBe('running');
    expect(status['particles']?.status).toBe('failed');
    expect(status['particles']?.error).toContain('no GPU');
    expect(status['effects']?.status).toBe('failed');
    expect(status['effects']?.error).toContain('particles');
    expect(status['core']?.status).toBe('running');
    expect(status['cursor']?.status).toBe('running');
    expect(log).toEqual(['init:core', 'init:cursor', 'start:core', 'start:cursor']);
    expect(onError).not.toHaveBeenCalled();
    const failed = events
      .getHistory()
      .filter((event) => event.type === 'kernel.engine.failed')
      .map((event) => event.payload as { id: string; skipped: boolean });
    expect(failed).toEqual(
      expect.arrayContaining([
        { id: 'particles', error: 'no GPU', skipped: false },
        expect.objectContaining({ id: 'effects', skipped: true }),
      ]),
    );
  });

  it('rolls back booted engines in reverse order when a critical engine fails', async () => {
    const log: string[] = [];
    const { platform } = createTestPlatform();
    const events = new EventBus();
    const kernel = new Kernel({ platform, events });

    kernel.register({ id: 'a', setup: () => lifecycle(log, 'a') });
    kernel.register({ id: 'b', dependencies: ['a'], setup: () => lifecycle(log, 'b') });
    kernel.register({
      id: 'c',
      dependencies: ['b'],
      setup: () => lifecycle(log, 'c', { initialize: () => Promise.reject(new Error('boom')) }),
    });

    await expect(kernel.boot()).rejects.toThrow(EngineBootError);

    expect(kernel.status).toBe('failed');
    expect(log).toEqual(['init:a', 'init:b', 'dispose:c', 'dispose:b', 'dispose:a']);
    expect(events.getHistory().some((event) => event.type === 'kernel.failed')).toBe(true);
    expect(() => kernel.get('a')).toThrow(KernelError);
  });

  it('rolls back started engines (stop then dispose) when a critical engine fails during start', async () => {
    const log: string[] = [];
    const { platform } = createTestPlatform();
    const kernel = new Kernel({ platform });

    kernel.register({ id: 'a', setup: () => lifecycle(log, 'a') });
    kernel.register({
      id: 'b',
      setup: () =>
        lifecycle(log, 'b', {
          start: () => {
            throw new Error('cannot start');
          },
        }),
    });

    await expect(kernel.boot()).rejects.toThrow(EngineBootError);

    expect(log).toEqual(['init:a', 'init:b', 'start:a', 'dispose:b', 'stop:a', 'dispose:a']);
    expect(kernel.status).toBe('failed');
  });

  it('disposes a failed non-critical engine and continues booting', async () => {
    const log: string[] = [];
    const { platform } = createTestPlatform();
    const kernel = new Kernel({ platform });

    kernel.register({ id: 'a', setup: () => lifecycle(log, 'a') });
    kernel.register({
      id: 'b',
      critical: false,
      setup: () =>
        lifecycle(log, 'b', {
          start: () => {
            throw new Error('late failure');
          },
        }),
    });

    const diagnostics = await kernel.boot();
    const b = diagnostics.engines.find((engine) => engine.id === 'b');

    expect(kernel.status).toBe('running');
    expect(b?.status).toBe('failed');
    expect(b?.error).toBe('late failure');
    expect(log).toEqual(['init:a', 'init:b', 'start:a', 'dispose:b']);
  });

  it('enforces per-hook timeouts', async () => {
    const { platform } = createTestPlatform();
    const kernel = new Kernel({ platform, bootTimeoutMs: 20 });

    kernel.register({ id: 'ok', setup: () => lifecycle([], 'ok') });
    kernel.register({
      id: 'hang',
      critical: false,
      setup: () => lifecycle([], 'hang', { initialize: () => new Promise<void>(() => undefined) }),
    });

    const diagnostics = await kernel.boot();
    const hang = diagnostics.engines.find((engine) => engine.id === 'hang');

    expect(kernel.status).toBe('running');
    expect(hang?.status).toBe('failed');
    expect(hang?.error).toContain('timed out');
  });

  it('suspends and resumes running engines in topological order', async () => {
    const log: string[] = [];
    const { platform } = createTestPlatform();
    const kernel = new Kernel({ platform });
    const hooks = (id: string): EngineLifecycle =>
      lifecycle(log, id, {
        pause: () => log.push(`pause:${id}`),
        resume: () => log.push(`resume:${id}`),
      });

    kernel.register({ id: 'a', setup: () => hooks('a') });
    kernel.register({ id: 'b', dependencies: ['a'], setup: () => hooks('b') });
    await kernel.boot();
    log.length = 0;

    kernel.suspend();
    expect(kernel.status).toBe('suspended');
    kernel.resume();

    expect(kernel.status).toBe('running');
    expect(log).toEqual(['pause:a', 'pause:b', 'resume:a', 'resume:b']);
    expect(kernel.diagnostics().engines.every((engine) => engine.status === 'running')).toBe(true);
  });

  it('shuts down in reverse topological order and is idempotent', async () => {
    const log: string[] = [];
    const { platform } = createTestPlatform();
    const kernel = new Kernel({ platform });

    kernel.register({ id: 'a', setup: () => lifecycle(log, 'a') });
    kernel.register({ id: 'b', dependencies: ['a'], setup: () => lifecycle(log, 'b') });
    await kernel.boot();
    log.length = 0;

    await kernel.shutdown();
    await kernel.shutdown();

    expect(log).toEqual(['stop:b', 'dispose:b', 'stop:a', 'dispose:a']);
    expect(kernel.status).toBe('disposed');
    expect(() => kernel.get('a')).toThrow(KernelError);
  });

  it('tolerates missing optional dependencies', async () => {
    const log: string[] = [];
    const { platform } = createTestPlatform();
    const kernel = new Kernel({ platform });
    kernel.register({
      id: 'theme',
      optionalDependencies: ['sound'],
      setup: (context) => {
        expect(context.kernel.tryGet('sound')).toBeUndefined();
        return lifecycle(log, 'theme');
      },
    });

    await kernel.boot();

    expect(kernel.status).toBe('running');
    expect(kernel.diagnostics().engines[0]?.status).toBe('running');
  });
});
