import { createBrowserPlatform } from '@ysa/platform';
import { ENGINE_IDS, bootAppRuntime } from '@ysa/react-integration';
import type { AppRuntime } from '@ysa/react-integration';
import { THEME_STORAGE_KEY } from '@ysa/theme-engine';
import { BOOT_EVENTS, emitBootEvent } from './bootEvents';
import { bindVisibilitySuspension } from './visibilitySuspension';

declare global {
  interface Window {
    __ysaBootTimer?: number;
  }
}

/** sessionStorage key used to show the boot overlay once per browser session. */
export const BOOT_STORAGE_KEY = 'ysa:booted';

const TOTAL_ENGINES = Object.keys(ENGINE_IDS).length;
/**
 * Minimum time the studio ident stays on screen (measured from module start)
 * so the CSS logo construction (pillar → bottom → accent → top, then the
 * wordmark and caption) can finish at its natural pace. It is a floor, never
 * an artificial delay: a slow kernel simply keeps the overlay up with its
 * real progress until it is ready.
 */
const MIN_BOOT_MS = 1400;
const BOOT_EXIT_FALLBACK_MS = 640;

let runtimePromise: Promise<AppRuntime> | null = null;
const moduleStartedAt = typeof performance !== 'undefined' ? performance.now() : 0;

function bootOverlay(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.getElementById('boot');
}

function setBootProgress(progress: number): void {
  const bar = document.getElementById('boot-bar');
  if (bar) bar.style.setProperty('--ysa-boot-progress', progress.toFixed(3));
}

function setBootStatus(text: string): void {
  const status = document.getElementById('boot-status');
  if (status) status.textContent = text;
}

function clearBootTimer(): void {
  if (typeof window !== 'undefined' && window.__ysaBootTimer !== undefined) {
    window.clearTimeout(window.__ysaBootTimer);
    window.__ysaBootTimer = undefined;
  }
}

function finishBoot(html: HTMLElement): void {
  document.getElementById('boot')?.remove();
  html.removeAttribute('data-boot');
  try {
    sessionStorage.setItem(BOOT_STORAGE_KEY, '1');
  } catch {
    // Storage can be unavailable (private mode / blocked cookies): the overlay
    // then simply shows again next visit.
  }
}

/**
 * Real error state (RFC-012): stops the safety timer, shows the kernel's error
 * message and lets the visitor continue to the fully server-rendered page.
 */
function showBootError(error: unknown): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const overlay = bootOverlay();
  const message = error instanceof Error ? error.message : String(error);
  clearBootTimer();
  if (!overlay) {
    finishBoot(html);
    emitBootEvent(BOOT_EVENTS.cancelled);
    return;
  }
  if (html.getAttribute('data-boot') === 'timeout') {
    finishBoot(html);
    emitBootEvent(BOOT_EVENTS.cancelled);
    return;
  }
  emitBootEvent(BOOT_EVENTS.cancelled);
  html.setAttribute('data-boot', 'error');
  setBootStatus(message);
  setBootProgress(0.08);

  const actions = document.getElementById('boot-actions');
  if (actions && actions.childElementCount === 0) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ysa-button ysa-button--secondary ysa-button--md boot__continue';
    button.textContent = overlay.dataset.continueLabel ?? 'Continue';
    button.addEventListener('click', () => finishBoot(html));
    actions.appendChild(button);
    button.focus({ preventScroll: true });
  }
  const title = document.querySelector<HTMLElement>('#boot [data-boot-title]');
  if (title) title.hidden = false;

  // Surface the failure for developers and automated checks.
  console.error('[ysa] runtime boot failed:', error);
}

function wireCrossTabTheme(runtime: AppRuntime): void {
  window.addEventListener('storage', (event) => {
    if (event.key === THEME_STORAGE_KEY) {
      runtime.engines.theme.handleExternalPreferenceChange(event.newValue);
    }
  });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/** Fades out the boot overlay once the kernel is actually running. */
async function dismissBootOverlay(): Promise<void> {
  const html = document.documentElement;
  const overlay = bootOverlay();

  if (!overlay) {
    finishBoot(html);
    emitBootEvent(BOOT_EVENTS.cancelled);
    return;
  }
  // The safety timer may have already hidden the overlay on very slow devices
  // (or the visitor navigated back mid-boot); never re-show it in that case.
  if (html.getAttribute('data-boot') !== 'pending') {
    finishBoot(html);
    emitBootEvent(BOOT_EVENTS.cancelled);
    return;
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    finishBoot(html);
    emitBootEvent(BOOT_EVENTS.cancelled);
    return;
  }

  html.setAttribute('data-boot', 'leaving');
  // Lets the hero intro animate in while the overlay fades away.
  emitBootEvent(BOOT_EVENTS.leaving);
  await new Promise<void>((resolve) => {
    let settled = false;
    let fallback = 0;
    function done(): void {
      if (settled) return;
      settled = true;
      overlay?.removeEventListener('transitionend', onTransitionEnd);
      window.clearTimeout(fallback);
      resolve();
    }
    // Only the overlay's own opacity fade ends the exit. Child transitions
    // (the card's faster fade, the progress fill) bubble with their own
    // shorter durations and must not cut the fade-out short.
    function onTransitionEnd(event: TransitionEvent): void {
      if (event.target !== overlay || event.propertyName !== 'opacity') return;
      done();
    }
    overlay.addEventListener('transitionend', onTransitionEnd);
    fallback = window.setTimeout(done, BOOT_EXIT_FALLBACK_MS);
  });
  finishBoot(html);
}

async function boot(): Promise<AppRuntime> {
  const html = document.documentElement;
  const overlayWasShown = html.getAttribute('data-boot') === 'pending';
  let readyCount = 0;

  const platform = createBrowserPlatform();
  const booted = await bootAppRuntime({
    platform,
    onEngineError: (error, engineId) => {
      console.error(`[ysa] engine "${engineId}" reported an error`, error);
    },
    onEngineProgress: (event) => {
      if (event.ready) {
        readyCount = Math.min(TOTAL_ENGINES, readyCount + 1);
        if (overlayWasShown) {
          setBootProgress(0.08 + 0.92 * (readyCount / TOTAL_ENGINES));
          setBootStatus(`kernel · ${event.engineId} ready`);
        }
      } else if (overlayWasShown) {
        setBootStatus(`kernel · ${event.engineId} degraded`);
      }
    },
  });

  clearBootTimer();
  wireCrossTabTheme(booted.runtime);
  // Hidden tabs suspend the kernel (Motion/Scene/Cursor/Interaction pause);
  // returning to the tab resumes it. Bound once per document with the runtime.
  bindVisibilitySuspension(booted.runtime);
  // CSS uses this flag to swap no-JS fallbacks (inline nav links) for the
  // hydrated controls (menu button, theme toggle).
  html.setAttribute('data-ysa', 'ready');

  if (overlayWasShown) {
    setBootProgress(1);
    setBootStatus('kernel · running');
    const reduced = platform.mediaQuery.matches('(prefers-reduced-motion: reduce)');
    if (!reduced) {
      const elapsed = performance.now() - moduleStartedAt;
      await wait(Math.max(0, MIN_BOOT_MS - elapsed));
    }
    await dismissBootOverlay();
  } else {
    finishBoot(html);
  }

  return booted.runtime;
}

/**
 * Lazily boots the runtime exactly once per document.
 *
 * The returned promise resolves after the kernel is running AND the boot
 * overlay has been dismissed, so islands that wait on it (reveal animations,
 * hero scene) start in sync with the first visible frame of the page.
 * Rejects if a critical engine fails; the error overlay then shows the real
 * diagnostic message and the static page remains usable.
 */
export function ensureRuntime(): Promise<AppRuntime> {
  if (!runtimePromise) {
    runtimePromise = boot().catch((error: unknown) => {
      runtimePromise = null;
      showBootError(error);
      throw error;
    });
  }
  return runtimePromise;
}

/** True when the runtime for this document has already been created. */
export function isRuntimeStarted(): boolean {
  return runtimePromise !== null;
}
