// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard } from './clipboard';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('copyTextToClipboard', () => {
  it('uses the async Clipboard API when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const ok = await copyTextToClipboard('hello@example.com', { clipboard: { writeText } });
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello@example.com');
  });

  it('falls back to execCommand when the Clipboard API rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    const ok = await copyTextToClipboard('hello@example.com', {
      clipboard: { writeText },
      document,
    });
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(execCommand).toHaveBeenCalledWith('copy');
    // The temporary textarea is always cleaned up.
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('reports failure when both paths fail', async () => {
    Object.defineProperty(document, 'execCommand', {
      value: vi.fn().mockReturnValue(false),
      configurable: true,
    });
    const ok = await copyTextToClipboard('hello@example.com', { clipboard: null, document });
    expect(ok).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('reports failure when execCommand throws', async () => {
    Object.defineProperty(document, 'execCommand', {
      value: vi.fn(() => {
        throw new Error('blocked');
      }),
      configurable: true,
    });
    const ok = await copyTextToClipboard('hello@example.com', { clipboard: null, document });
    expect(ok).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });
});
