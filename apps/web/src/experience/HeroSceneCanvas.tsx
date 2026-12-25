import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { RuntimeProvider, useRuntime } from '@ysa/react-integration';
import { ensureRuntime } from './bootstrap';
import { HERO_SCENE_ID, HeroScene } from './hero/HeroScene';
import { readScenePalette } from './hero/palette';

function HeroCanvasInner(): ReactNode {
  const runtime = useRuntime();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!runtime || !canvas) return;
    // Before hydration / boot there was no runtime and the transparent canvas
    // simply sat above the CSS fallback; restore that state on a retry.
    canvas.hidden = false;
    canvas.removeAttribute('data-scene-ready');
    const sceneEngine = runtime.engines.scene;
    if (!sceneEngine) {
      // Without the scene engine the CSS fallback artwork is the hero.
      canvas.hidden = true;
      return;
    }

    const scene = new HeroScene({
      canvas,
      getPalette: readScenePalette,
      direction: document.documentElement.dir === 'rtl' ? -1 : 1,
    });

    let unregister: (() => void) | null = null;
    try {
      unregister = sceneEngine.register(scene);
    } catch (error) {
      console.warn('[ysa] hero scene could not be registered', error);
      canvas.hidden = true;
      return;
    }
    if (scene.status === 'failed' || scene.status === 'disposed') {
      // WebGL2 unsupported or the shader failed to compile: keep the static
      // CSS artwork behind the canvas.
      canvas.hidden = true;
      try {
        unregister?.();
      } catch {
        // already removed after a failure
      }
      return;
    }

    // The scene paints its first frame on register; once that frame has had a
    // chance to present, fade the canvas in over the static CSS artwork so the
    // handoff from the boot ident never pops.
    let readyFrame = 0;
    let readyFrameInner = 0;
    const markReady = (): void => {
      readyFrame = window.requestAnimationFrame(() => {
        readyFrame = 0;
        readyFrameInner = window.requestAnimationFrame(() => {
          readyFrameInner = 0;
          canvas.setAttribute('data-scene-ready', 'true');
        });
      });
    };
    markReady();

    // Pointer parallax (ignored for touch / pen input).
    const unsubscribePointer = runtime.platform.pointer.subscribe({
      move: (sample) => {
        if (sample.pointerType === 'touch') return;
        const { width, height } = runtime.platform.viewport.getSize();
        if (width < 1 || height < 1) return;
        scene.setPointer((sample.x / width) * 2 - 1, 1 - (sample.y / height) * 2);
      },
      leave: () => scene.clearPointer(),
    });

    // The scene reads its palette from the active theme's CSS tokens.
    const unsubscribeTheme = runtime.engines.theme.subscribe(() => {
      scene.setPalette(readScenePalette());
    });

    // Only animate while the hero is actually on screen.
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (entry && sceneEngine.getScene(HERO_SCENE_ID) === scene) {
            sceneEngine.setSceneActive(HERO_SCENE_ID, entry.isIntersecting);
          }
        },
        { threshold: 0.01 },
      );
      observer.observe(canvas);
    }

    return () => {
      if (readyFrame) window.cancelAnimationFrame(readyFrame);
      if (readyFrameInner) window.cancelAnimationFrame(readyFrameInner);
      canvas.removeAttribute('data-scene-ready');
      observer?.disconnect();
      unsubscribeTheme();
      unsubscribePointer();
      try {
        unregister?.();
      } catch {
        // the scene may have failed and been disposed by the engine already
      }
    };
  }, [runtime]);

  return <canvas ref={canvasRef} className="hero__canvas" aria-hidden="true" data-hero-canvas />;
}

/** Client island wrapper for the procedural WebGL2 hero (RFC-014). */
export default function HeroSceneCanvas(): ReactNode {
  return (
    <RuntimeProvider loader={ensureRuntime}>
      <HeroCanvasInner />
    </RuntimeProvider>
  );
}
