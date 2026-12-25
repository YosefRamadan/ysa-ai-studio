import type { ViewportSize } from '@ysa/platform';
import { BaseScene, FullscreenPass, WebGLSetupError, computeBackingSize } from '@ysa/scene-engine';
import type { SceneContext, SceneFrame } from '@ysa/scene-engine';
import { FALLBACK_SCENE_PALETTE, readScenePalette } from './palette';
import type { ScenePalette } from './palette';
import { HERO_FRAGMENT_SHADER, HERO_UNIFORMS } from './shaders';

export const HERO_SCENE_ID = 'hero';
/** Frozen shader time used for the single frame under reduced motion. */
export const HERO_STATIC_TIME = 14;
const INITIAL_TIME = 6;
/** Lower = heavier inertia: the light drifts toward the pointer, it never chases it. */
const POINTER_SMOOTHING = 1.7;

export interface HeroSceneOptions {
  readonly canvas: HTMLCanvasElement;
  /** Palette source. Defaults to reading the active theme's CSS scene tokens. */
  readonly getPalette?: () => ScenePalette;
  readonly getDevicePixelRatio?: () => number;
  /** 1 = light source on the right (LTR), -1 = mirrored composition (RTL). */
  readonly direction?: 1 | -1;
}

/**
 * "Signal Horizon" — the procedural WebGL2 hero scene (RFC-014, ADR-0003).
 *
 * Lifecycle is fully owned by the Scene Engine (`@ysa/scene-engine`):
 * initialize -> mount -> activate <-> pause -> dispose. The scene never
 * schedules its own frames; the Scene Engine's single Motion Engine loop calls
 * `onFrame` only while the scene is active and the document is visible.
 *
 * Reduced motion: the Motion Engine cancels the loop, and this scene renders a
 * single static frame instead (on activation, resize, palette change and
 * context restore).
 */
export class HeroScene extends BaseScene {
  readonly id = HERO_SCENE_ID;
  readonly layer = 'background' as const;

  private readonly canvas: HTMLCanvasElement;
  private readonly getPalette: () => ScenePalette;
  private readonly getDevicePixelRatio: () => number;
  private direction: 1 | -1;

  private gl: WebGL2RenderingContext | null = null;
  private pass: FullscreenPass | null = null;
  private palette: ScenePalette = FALLBACK_SCENE_PALETTE;
  private cssWidth = 0;
  private cssHeight = 0;
  private backingWidth = 0;
  private backingHeight = 0;
  private time = INITIAL_TIME;
  private pointerX = 0;
  private pointerY = 0;
  private targetPointerX = 0;
  private targetPointerY = 0;
  private contextLost = false;
  private disposed = false;

  private readonly onContextLost = (event: Event): void => {
    // Prevent default so the browser is allowed to restore the context.
    event.preventDefault();
    this.contextLost = true;
  };

  private readonly onContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    try {
      this.buildPass();
      this.render(this.reducedFrameTime());
    } catch (error) {
      // A failed restore leaves the static CSS hero artwork visible.
      console.error('[ysa] hero scene could not restore its WebGL context', error);
    }
  };

  constructor(options: HeroSceneOptions) {
    super();
    this.canvas = options.canvas;
    this.getPalette = options.getPalette ?? readScenePalette;
    this.getDevicePixelRatio =
      options.getDevicePixelRatio ??
      (() => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
    this.direction = options.direction ?? 1;
  }

  /** Updates the palette from the active theme and repaints when idle (reduced motion). */
  setPalette(palette: ScenePalette): void {
    this.palette = palette;
    this.uploadPalette();
    this.repaintIfStatic();
  }

  setDirection(direction: 1 | -1): void {
    if (this.direction === direction) return;
    this.direction = direction;
    this.repaintIfStatic();
  }

  /** Target pointer in normalized viewport coordinates, -1..1 on both axes. */
  setPointer(normalizedX: number, normalizedY: number): void {
    this.targetPointerX = clamp(normalizedX, -1, 1);
    this.targetPointerY = clamp(normalizedY, -1, 1);
  }

  clearPointer(): void {
    this.targetPointerX = 0;
    this.targetPointerY = 0;
  }

  protected override onInitialize(context: SceneContext): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
    });
    if (!gl) {
      throw new WebGLSetupError(
        'WebGL2 is not available; the static hero artwork is shown instead.',
      );
    }
    this.gl = gl;
    this.palette = this.getPalette();
    this.buildPass();
    this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
    this.applySize(context.getViewport());
    context.subscribeReducedMotion((reduced) => {
      if (reduced) this.repaintStatic();
    });
  }

  protected override onActivate(): void {
    this.time = this.sceneContext.getReducedMotion() ? HERO_STATIC_TIME : INITIAL_TIME;
    this.pointerX = 0;
    this.pointerY = 0;
    this.targetPointerX = 0;
    this.targetPointerY = 0;
    // Paint immediately so the first visible frame is never blank while the
    // Scene Engine's loop is starting up.
    this.render(this.reducedFrameTime());
  }

  protected override onResize(size: ViewportSize): void {
    this.applySize(size);
  }

  protected override onFrame(frame: SceneFrame): void {
    if (this.contextLost || !this.pass) return;
    this.time += frame.deltaMs / 1000;
    const smoothing = 1 - Math.exp(-(frame.deltaMs / 1000) * POINTER_SMOOTHING);
    this.pointerX += (this.targetPointerX - this.pointerX) * smoothing;
    this.pointerY += (this.targetPointerY - this.pointerY) * smoothing;
    this.render(this.time);
  }

  protected override onDispose(): void {
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    this.pass?.dispose();
    this.pass = null;
    const gl = this.gl;
    this.gl = null;
    if (gl) {
      // Release the context eagerly instead of waiting for garbage collection.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }

  private buildPass(): void {
    const gl = this.gl;
    if (!gl) return;
    this.pass?.dispose();
    this.pass = new FullscreenPass(gl, HERO_FRAGMENT_SHADER, [...HERO_UNIFORMS]);
    this.uploadPalette();
  }

  private uploadPalette(): void {
    const pass = this.pass;
    if (!pass) return;
    pass.use();
    pass.setColor('uBase', this.palette.base);
    pass.setColor('uHorizon', this.palette.horizon);
    pass.setColor('uGrid', this.palette.grid);
    pass.setColor('uLight', this.palette.light);
    pass.setColor('uDust', this.palette.dust);
  }

  private applySize(size: ViewportSize): void {
    this.cssWidth = Math.max(1, size.width);
    this.cssHeight = Math.max(1, size.height);
    const backing = computeBackingSize(this.cssWidth, this.cssHeight, this.getDevicePixelRatio());
    this.backingWidth = backing.width;
    this.backingHeight = backing.height;
    if (this.canvas.width !== backing.width) this.canvas.width = backing.width;
    if (this.canvas.height !== backing.height) this.canvas.height = backing.height;
    this.repaintStatic();
  }

  private reducedFrameTime(): number {
    return this.sceneContext.getReducedMotion() ? HERO_STATIC_TIME : this.time;
  }

  /** Under reduced motion the loop is stopped, so redraw once after a visible change. */
  private repaintIfStatic(): void {
    if (this.status === 'active' && this.sceneContext.getReducedMotion()) {
      this.repaintStatic();
    }
  }

  private repaintStatic(): void {
    if (this.status !== 'active') return;
    this.render(this.reducedFrameTime());
  }

  private render(time: number): void {
    const gl = this.gl;
    const pass = this.pass;
    if (!gl || !pass || this.contextLost || this.backingWidth < 1 || this.backingHeight < 1) return;
    pass.use();
    pass.setFloat('uTime', time);
    pass.setVec2('uResolution', this.backingWidth, this.backingHeight);
    pass.setVec2('uPointer', this.pointerX, this.pointerY);
    pass.setFloat('uDir', this.direction);
    gl.viewport(0, 0, this.backingWidth, this.backingHeight);
    pass.draw();
  }
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
