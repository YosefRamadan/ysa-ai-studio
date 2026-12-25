import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootAppRuntime } from '@ysa/react-integration';
import type { AppRuntime } from '@ysa/react-integration';
import { createTestPlatform } from '@ysa/platform';
import { bindVisibilitySuspension } from './visibilitySuspension';
import type { VisibilityDocument } from './visibilitySuspension';

class FakeDocument implements VisibilityDocument {
  visibilityState: DocumentVisibilityState = 'visible';
  private readonly target = new EventTarget();

  addEventListener(type: 'visibilitychange', listener: () => void): void {
    this.target.addEventListener(type, listener);
  }

  removeEventListener(type: 'visibilitychange', listener: () => void): void {
    this.target.removeEventListener(type, listener);
  }

  setVisibility(state: DocumentVisibilityState): void {
    this.visibilityState = state;
    this.target.dispatchEvent(new Event('visibilitychange'));
  }
}

describe('bindVisibilitySuspension', () => {
  it('suspends when hidden and resumes when visible again', () => {
    const kernel = { suspend: vi.fn(), resume: vi.fn() };
    const doc = new FakeDocument();
    const dispose = bindVisibilitySuspension({ kernel }, doc);

    expect(kernel.suspend).not.toHaveBeenCalled();
    expect(kernel.resume).not.toHaveBeenCalled();

    doc.setVisibility('hidden');
    expect(kernel.suspend).toHaveBeenCalledTimes(1);
    expect(kernel.resume).not.toHaveBeenCalled();

    doc.setVisibility('visible');
    expect(kernel.resume).toHaveBeenCalledTimes(1);

    dispose();
  });

  it('suspends immediately when the document is already hidden at bind time', () => {
    const kernel = { suspend: vi.fn(), resume: vi.fn() };
    const doc = new FakeDocument();
    doc.visibilityState = 'hidden';
    bindVisibilitySuspension({ kernel }, doc);

    expect(kernel.suspend).toHaveBeenCalledTimes(1);
    expect(kernel.resume).not.toHaveBeenCalled();
  });

  it('stops observing after dispose (idempotent)', () => {
    const kernel = { suspend: vi.fn(), resume: vi.fn() };
    const doc = new FakeDocument();
    const dispose = bindVisibilitySuspension({ kernel }, doc);

    dispose();
    dispose();
    doc.setVisibility('hidden');
    doc.setVisibility('visible');

    expect(kernel.suspend).not.toHaveBeenCalled();
    expect(kernel.resume).not.toHaveBeenCalled();
  });
});

describe('visibility suspension with the real kernel', () => {
  const runtimes: AppRuntime[] = [];

  afterEach(async () => {
    for (const runtime of runtimes.splice(0)) await runtime.kernel.shutdown();
  });

  it('moves the booted kernel between running and suspended', async () => {
    const harness = createTestPlatform();
    const { runtime } = await bootAppRuntime({ platform: harness.platform });
    runtimes.push(runtime);
    expect(runtime.kernel.status).toBe('running');

    const doc = new FakeDocument();
    const dispose = bindVisibilitySuspension(runtime, doc);

    doc.setVisibility('hidden');
    expect(runtime.kernel.status).toBe('suspended');
    // Engine interfaces stay reachable while paused.
    expect(runtime.engines.motion).not.toBeNull();

    doc.setVisibility('visible');
    expect(runtime.kernel.status).toBe('running');

    dispose();
  });
});
