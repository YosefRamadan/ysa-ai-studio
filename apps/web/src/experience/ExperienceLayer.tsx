import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { CursorLayer, EngineBoundary, RuntimeProvider, useRuntime } from '@ysa/react-integration';
import { ensureRuntime } from './bootstrap';
import { createRevealController, createStaticMagneticBinder } from './staticBindings';
import type { RevealController } from './staticBindings';

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Mounted once per page. Everything here is progressive enhancement layered on
 * top of a fully server-rendered document:
 *
 *  - Scroll reveals (armed only after JS runs; no-JS users see all content).
 *  - Hero intro reveals, only while the boot overlay is on screen.
 *  - Static `[data-magnetic]` targets bound to the Cursor Engine.
 *  - The custom cursor layer (rendered by @ysa/react-integration).
 */
function ExperienceBindings(): ReactNode {
  const runtime = useRuntime();
  const revealRef = useRef<RevealController | null>(null);

  // Reveals start as soon as the island hydrates so the hero intro can play
  // behind the fading boot overlay.
  useEffect(() => {
    const controller = createRevealController({ reducedMotion: prefersReducedMotion() });
    revealRef.current = controller;
    return () => {
      controller.dispose();
      revealRef.current = null;
    };
  }, []);

  // Keep reveals in sync with the Motion Engine's reduced-motion state.
  useEffect(() => {
    if (!runtime) return;
    const sync = (reduced: boolean): void => {
      revealRef.current?.setReducedMotion(reduced);
    };
    sync(runtime.engines.motion.reducedMotion);
    return runtime.engines.motion.subscribeReducedMotion(sync);
  }, [runtime]);

  // Static magnetic targets for server-rendered buttons/links.
  useEffect(() => {
    if (!runtime?.engines.cursor) return;
    const binder = createStaticMagneticBinder(runtime);
    binder.sync();
    if (binder.size === 0) {
      binder.dispose();
      return;
    }

    const raf = runtime.platform.raf;
    let frame = 0;
    const scheduleRefresh = (): void => {
      if (frame) return;
      frame = raf.request(() => {
        frame = 0;
        binder.refresh();
      });
    };

    window.addEventListener('scroll', scheduleRefresh, { passive: true });
    window.addEventListener('resize', scheduleRefresh, { passive: true });
    // Layout shifts (web fonts, expanding panels) move target rects.
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleRefresh) : null;
    if (resizeObserver && document.body) resizeObserver.observe(document.body);
    if (typeof document.fonts !== 'undefined') {
      document.fonts.ready.then(scheduleRefresh).catch(() => undefined);
    }

    // Islands (mobile drawer, conditional content) can add or remove targets
    // after mount; keep the field in sync without polling.
    const mutations =
      typeof MutationObserver !== 'undefined' && document.body
        ? new MutationObserver(() => {
            binder.sync();
            scheduleRefresh();
          })
        : null;
    mutations?.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (frame) raf.cancel(frame);
      window.removeEventListener('scroll', scheduleRefresh);
      window.removeEventListener('resize', scheduleRefresh);
      resizeObserver?.disconnect();
      mutations?.disconnect();
      binder.dispose();
    };
  }, [runtime]);

  return (
    <EngineBoundary
      fallback={null}
      onError={(error) => console.error('[ysa] cursor layer failed', error)}
    >
      <CursorLayer />
    </EngineBoundary>
  );
}

export default function ExperienceLayer(): ReactNode {
  return (
    <RuntimeProvider loader={ensureRuntime}>
      <ExperienceBindings />
    </RuntimeProvider>
  );
}
