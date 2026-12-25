import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@ysa/event-engine';
import { MotionEngine } from '@ysa/motion-engine';
import { createTestPlatform } from '@ysa/platform';
import type { ViewportSize } from '@ysa/platform';
import {
  BaseScene,
  FULLSCREEN_VERTEX_SHADER,
  FullscreenPass,
  SCENE_EVENTS,
  SceneEngine,
  SceneTransitionError,
  WebGLSetupError,
  compileShader,
  computeBackingSize,
  hexToRgb01,
  linkProgram,
} from './index';
import type { SceneContext, SceneFrame, SceneLayer, SceneStatus } from './index';

class TestScene extends BaseScene {
  readonly id: string;
  readonly layer: SceneLayer;
  frames: SceneFrame[] = [];
  log: string[];
  failOnFrame = false;
  context: SceneContext | null = null;
  resizes: ViewportSize[] = [];

  constructor(
    id: string,
    layer: SceneLayer = 'world',
    log: string[] = [],
    options: { failOnFrame?: boolean } = {},
  ) {
    super();
    this.id = id;
    this.layer = layer;
    this.log = log;
    this.failOnFrame = options.failOnFrame ?? false;
  }

  protected override onInitialize(context: SceneContext): void {
    this.context = context;
    this.log.push(`init:${this.id}`);
  }
  protected override onMount(): void {
    this.log.push(`mount:${this.id}`);
  }
  protected override onActivate(): void {
    this.log.push(`activate:${this.id}`);
  }
  protected override onDeactivate(): void {
    this.log.push(`deactivate:${this.id}`);
  }
  protected override onPause(): void {
    this.log.push(`pause:${this.id}`);
  }
  protected override onResume(): void {
    this.log.push(`resume:${this.id}`);
  }
  protected override onFrame(frame: SceneFrame): void {
    this.frames.push(frame);
    if (this.failOnFrame) throw new Error(`${this.id} exploded`);
  }
  protected override onResize(size: ViewportSize): void {
    this.resizes.push(size);
  }
  protected override onDispose(): void {
    this.log.push(`dispose:${this.id}`);
  }
}

function setup() {
  const harness = createTestPlatform();
  const events = new EventBus();
  const motion = new MotionEngine({ platform: harness.platform, events });
  motion.initialize();
  motion.start();
  const sceneEngine = new SceneEngine({ platform: harness.platform, motion, events });
  sceneEngine.initialize();
  return { harness, events, motion, sceneEngine };
}

describe('BaseScene', () => {
  it('enforces the lifecycle state machine', () => {
    const scene = new TestScene('solo');
    expect(scene.status).toBe('uninitialized');
    expect(() => scene.mount()).toThrow(SceneTransitionError);
    expect(() => scene.activate()).toThrow(/cannot activate/);

    const context: SceneContext = {
      events: new EventBus(),
      getViewport: () => ({ width: 100, height: 100 }),
      getReducedMotion: () => false,
      subscribeReducedMotion: () => () => undefined,
    };
    scene.initialize(context);
    expect(() => scene.initialize(context)).toThrow(/cannot initialize/);
    expect(() => scene.activate()).toThrow(/cannot activate/);
    scene.mount();
    scene.activate();
    scene.pause();
    expect(scene.frames).toHaveLength(0);
    scene.frame({ deltaMs: 16, elapsedMs: 16 });
    expect(scene.frames).toHaveLength(0); // paused scenes do not receive frames
    scene.resume();
    scene.frame({ deltaMs: 16, elapsedMs: 32 });
    expect(scene.frames).toHaveLength(1);
    scene.deactivate();
    expect(scene.status).toBe('mounted');
    scene.dispose();
    expect(scene.status).toBe('disposed');
    scene.dispose();
  });

  it('marks the scene as failed when onInitialize throws', () => {
    class BrokenScene extends BaseScene {
      readonly id = 'broken';
      readonly layer: SceneLayer = 'world';
      protected override onInitialize(): void {
        throw new Error('no context');
      }
    }
    const scene = new BrokenScene();
    const context: SceneContext = {
      events: new EventBus(),
      getViewport: () => ({ width: 1, height: 1 }),
      getReducedMotion: () => false,
      subscribeReducedMotion: () => () => undefined,
    };
    expect(() => scene.initialize(context)).toThrow('no context');
    expect(scene.status).toBe('failed');
    expect(scene.error).toBe('no context');
  });
});

describe('SceneEngine', () => {
  it('boots scenes in layer order during start, independent of registration order', () => {
    const log: string[] = [];
    const { sceneEngine } = setup();
    sceneEngine.register(new TestScene('overlay', 'overlay', log));
    sceneEngine.register(new TestScene('background', 'background', log));
    sceneEngine.register(new TestScene('effects', 'effects', log));

    sceneEngine.start();

    expect(log).toEqual([
      'init:background',
      'mount:background',
      'activate:background',
      'init:effects',
      'mount:effects',
      'activate:effects',
      'init:overlay',
      'mount:overlay',
      'activate:overlay',
    ]);
    expect(sceneEngine.diagnostics().scenes.map((scene) => scene.id)).toEqual([
      'background',
      'effects',
      'overlay',
    ]);
  });

  it('renders active scenes every frame in deterministic layer order from the shared loop', () => {
    const order: string[] = [];
    class RecordingScene extends TestScene {
      protected override onFrame(frame: SceneFrame): void {
        super.onFrame(frame);
        order.push(this.id);
      }
    }
    const { harness, sceneEngine, motion } = setup();
    sceneEngine.register(new RecordingScene('overlay', 'overlay'));
    sceneEngine.register(new RecordingScene('world', 'world'));
    sceneEngine.register(new RecordingScene('background', 'background'));
    sceneEngine.start();

    expect(harness.clock.pendingFrames()).toBe(1);
    harness.clock.advance(16);
    harness.clock.advance(16);
    harness.clock.advance(16);

    expect(order).toEqual([
      'background',
      'world',
      'overlay',
      'background',
      'world',
      'overlay',
      'background',
      'world',
      'overlay',
    ]);
    const frame = sceneEngine.getScene('world') as TestScene;
    expect(frame.frames.map((f) => f.deltaMs)).toEqual([16, 16, 16]);
    expect(frame.frames.at(-1)?.elapsedMs).toBe(48);
    // A single shared RAF loop drives both engines.
    expect(harness.clock.pendingFrames()).toBe(1);
    expect(motion.activeCount).toBe(1);
  });

  it('stops the loop when every scene is paused and resumes when reactivated', () => {
    const { harness, sceneEngine } = setup();
    const hero = new TestScene('hero', 'background');
    sceneEngine.register(hero);
    sceneEngine.start();
    harness.clock.advance(16);
    expect(hero.frames).toHaveLength(1);

    sceneEngine.setSceneActive('hero', false);
    expect(hero.status).toBe('paused');
    expect(harness.clock.pendingFrames()).toBe(0);
    harness.clock.advance(16);
    expect(hero.frames).toHaveLength(1);

    sceneEngine.setSceneActive('hero', true);
    expect(hero.status).toBe('active');
    harness.clock.advance(16);
    expect(hero.frames).toHaveLength(2);
  });

  it('suspends and resumes scenes with the kernel lifecycle', () => {
    const { harness, sceneEngine } = setup();
    const scene = new TestScene('hero', 'world');
    sceneEngine.register(scene);
    sceneEngine.start();
    harness.clock.advance(16);

    sceneEngine.pause();
    expect(scene.status).toBe('paused');
    expect(sceneEngine.diagnostics().status).toBe('suspended');
    expect(harness.clock.pendingFrames()).toBe(0);
    harness.clock.advance(16);
    expect(scene.frames).toHaveLength(1);

    sceneEngine.resume();
    expect(scene.status).toBe('active');
    harness.clock.advance(16);
    expect(scene.frames).toHaveLength(2);
  });

  it('brings up and renders a scene registered while the engine is suspended', () => {
    const log: string[] = [];
    const { harness, sceneEngine } = setup();
    sceneEngine.start();
    sceneEngine.pause();
    expect(sceneEngine.diagnostics().status).toBe('suspended');

    const late = new TestScene('hero-late', 'world', log);
    sceneEngine.register(late);
    // The scene is brought up right away, but no loop runs while suspended.
    expect(late.status).toBe('active');
    expect(log).toEqual(['init:hero-late', 'mount:hero-late', 'activate:hero-late']);
    expect(harness.clock.pendingFrames()).toBe(0);
    harness.clock.advance(16);
    expect(late.frames).toHaveLength(0);

    sceneEngine.resume();
    harness.clock.advance(16);
    expect(late.frames).toHaveLength(1);
  });

  it('brings up scenes registered after start and disposes removed scenes', () => {
    const log: string[] = [];
    const { harness, sceneEngine } = setup();
    sceneEngine.start();
    expect(harness.clock.pendingFrames()).toBe(0);

    const late = new TestScene('late', 'effects', log);
    const unregister = sceneEngine.register(late);
    expect(late.status).toBe('active');
    expect(log).toEqual(['init:late', 'mount:late', 'activate:late']);
    harness.clock.advance(16);
    expect(late.frames).toHaveLength(1);

    unregister();
    expect(late.status).toBe('disposed');
    expect(sceneEngine.getScene('late')).toBeUndefined();
    expect(harness.clock.pendingFrames()).toBe(0);
    expect(() => sceneEngine.register(late)).not.toThrow();
  });

  it('rejects duplicate scene ids', () => {
    const { sceneEngine } = setup();
    sceneEngine.register(new TestScene('dup', 'world'));
    expect(() => sceneEngine.register(new TestScene('dup', 'world'))).toThrow(/already registered/);
  });

  it('isolates frame errors, deactivates the failing scene and keeps others rendering', () => {
    const { harness, events, sceneEngine } = setup();
    const failing = new TestScene('failing', 'world', [], { failOnFrame: true });
    const healthy = new TestScene('healthy', 'effects');
    // Healthy is registered first so it renders during the same frame after the failure.
    sceneEngine.register(healthy);
    sceneEngine.register(failing);
    sceneEngine.start();

    const failures: Array<{ id: string; error: string }> = [];
    events.subscribe<{ id: string; error: string }>(SCENE_EVENTS.failed, (event) =>
      failures.push(event.payload),
    );

    harness.clock.advance(16);
    harness.clock.advance(16);

    expect(failures).toEqual([{ id: 'failing', error: 'failing exploded' }]);
    expect(failing.status).toBe('mounted');
    expect(healthy.frames.length).toBeGreaterThanOrEqual(1);
    expect(harness.clock.pendingFrames()).toBe(1);
  });

  it('forwards viewport resizes to live scenes and exposes live reduced motion', () => {
    const { harness, sceneEngine } = setup();
    const scene = new TestScene('hero', 'world');
    sceneEngine.register(scene);
    sceneEngine.start();

    harness.viewport.set(390, 844);
    expect(scene.resizes).toEqual([{ width: 390, height: 844 }]);
    expect(scene.context?.getViewport()).toEqual({ width: 390, height: 844 });

    const seen: boolean[] = [];
    scene.context?.subscribeReducedMotion((reduced) => seen.push(reduced));
    expect(scene.context?.getReducedMotion()).toBe(false);
    harness.media.set('(prefers-reduced-motion: reduce)', true);
    expect(scene.context?.getReducedMotion()).toBe(true);
    expect(seen).toEqual([true]);
  });

  it('disposes scenes in reverse layer order and reports diagnostics', () => {
    const log: string[] = [];
    const { harness, sceneEngine } = setup();
    sceneEngine.register(new TestScene('a', 'background', log));
    sceneEngine.register(new TestScene('b', 'overlay', log));
    sceneEngine.start();
    log.length = 0;

    const diagnostics = sceneEngine.diagnostics();
    expect(diagnostics.status).toBe('running');
    expect(diagnostics.scenes.map((scene) => scene.status)).toEqual(['active', 'active']);

    sceneEngine.dispose();

    expect(log).toEqual(['deactivate:b', 'dispose:b', 'deactivate:a', 'dispose:a']);
    expect(sceneEngine.diagnostics().status).toBe('disposed');
    expect(sceneEngine.diagnostics().scenes).toEqual([]);
    expect(harness.clock.pendingFrames()).toBe(0);
  });

  it('stops the loop under reduced motion and restarts it when the preference clears', () => {
    const { harness, sceneEngine } = setup();
    const scene = new TestScene('hero', 'background');
    sceneEngine.register(scene);
    sceneEngine.start();
    harness.clock.advance(16);
    expect(scene.frames).toHaveLength(1);
    expect(harness.clock.pendingFrames()).toBe(1);

    harness.media.set('(prefers-reduced-motion: reduce)', true);
    expect(harness.clock.pendingFrames()).toBe(0);
    harness.clock.advance(16);
    expect(scene.frames).toHaveLength(1);
    expect(scene.status).toBe('active');

    harness.media.set('(prefers-reduced-motion: reduce)', false);
    expect(harness.clock.pendingFrames()).toBe(1);
    harness.clock.advance(16);
    expect(scene.frames).toHaveLength(2);
  });

  it('keeps running when a scene fails during startup', () => {
    const { harness, sceneEngine } = setup();
    const log: string[] = [];
    class InitFail extends BaseScene {
      readonly id = 'init-fail';
      readonly layer: SceneLayer = 'effects';
      protected override onInitialize(): void {
        throw new Error('init failed');
      }
    }
    sceneEngine.register(new InitFail());
    const ok = new TestScene('ok', 'world', log);
    sceneEngine.register(ok);
    const onError = vi.fn();
    void onError;

    expect(() => sceneEngine.start()).not.toThrow();
    expect(ok.status).toBe('active');
    expect(sceneEngine.diagnostics().scenes.find((scene) => scene.id === 'init-fail')?.status).toBe(
      'disposed' as SceneStatus,
    );
    harness.clock.advance(16);
    expect(ok.frames).toHaveLength(1);
  });
});

describe('WebGL utilities', () => {
  it('converts hex colors and caps device pixel ratio at 2', () => {
    expect(hexToRgb01('#7C5CFF')).toEqual([124 / 255, 92 / 255, 1]);
    expect(() => hexToRgb01('rgba(0,0,0,1)')).toThrow(/RRGGBB/);
    expect(computeBackingSize(1440, 900, 1)).toEqual({ width: 1440, height: 900, dpr: 1 });
    expect(computeBackingSize(100, 50, 3)).toEqual({ width: 200, height: 100, dpr: 2 });
    expect(computeBackingSize(0, 0, 0)).toEqual({ width: 1, height: 1, dpr: 1 });
  });

  function createFakeGl(linkStatus = true, compileStatus = true) {
    const calls: string[] = [];
    const gl = {
      VERTEX_SHADER: 0x8b31,
      FRAGMENT_SHADER: 0x8b30,
      COMPILE_STATUS: 0x8b81,
      LINK_STATUS: 0x8b82,
      TRIANGLES: 0x0004,
      createShader: vi.fn((type: number) => ({ type }) as unknown as WebGLShader),
      shaderSource: vi.fn(() => calls.push('shaderSource')),
      compileShader: vi.fn(() => calls.push('compileShader')),
      getShaderParameter: vi.fn(() => compileStatus),
      getShaderInfoLog: vi.fn(() => 'syntax error'),
      deleteShader: vi.fn(() => calls.push('deleteShader')),
      createProgram: vi.fn(() => ({}) as WebGLProgram),
      attachShader: vi.fn(),
      linkProgram: vi.fn(),
      getProgramParameter: vi.fn(() => linkStatus),
      getProgramInfoLog: vi.fn(() => 'link error'),
      deleteProgram: vi.fn(),
      createVertexArray: vi.fn(() => ({}) as WebGLVertexArrayObject),
      deleteVertexArray: vi.fn(),
      getUniformLocation: vi.fn((_program: WebGLProgram, name: string) => ({ name })),
      useProgram: vi.fn(),
      uniform1f: vi.fn(),
      uniform2f: vi.fn(),
      uniform3f: vi.fn(),
      bindVertexArray: vi.fn(),
      drawArrays: vi.fn(),
    };
    return { gl: gl as unknown as WebGL2RenderingContext, mock: gl, calls };
  }

  it('compiles shaders and reports compile failures with the info log', () => {
    const ok = createFakeGl();
    expect(compileShader(ok.gl, ok.gl.VERTEX_SHADER, 'void main(){}')).toBeTruthy();
    expect(ok.calls).toContain('compileShader');

    const bad = createFakeGl(true, false);
    expect(() => compileShader(bad.gl, bad.gl.VERTEX_SHADER, 'bad')).toThrow(WebGLSetupError);
    expect(bad.mock.deleteShader).toHaveBeenCalled();
  });

  it('links programs and surfaces link errors', () => {
    const ok = createFakeGl();
    expect(linkProgram(ok.gl, 'v', 'f')).toBeTruthy();
    expect(ok.mock.deleteShader).toHaveBeenCalledTimes(2);

    const bad = createFakeGl(false);
    expect(() => linkProgram(bad.gl, 'v', 'f')).toThrow(/Program link failed: link error/);
    expect(bad.mock.deleteProgram).toHaveBeenCalled();
  });

  it('FullscreenPass caches uniform locations, sets values and disposes resources', () => {
    const { gl, mock } = createFakeGl();
    const pass = new FullscreenPass(gl, 'fragment', [
      'uTime',
      'uResolution',
      'uColor',
      'uTint',
      'uMissing',
    ]);
    expect(mock.getUniformLocation).toHaveBeenCalledTimes(5);

    pass.setFloat('uTime', 1.5);
    pass.setVec2('uResolution', 1440, 900);
    pass.setVec3('uColor', 0.1, 0.2, 0.3);
    pass.setColor('uTint', '#0C0C0E');
    // Unknown uniforms are ignored gracefully.
    pass.setFloat('uMissing', 1);
    pass.setFloat('uUnknown', 2);

    expect(mock.uniform1f).toHaveBeenCalledTimes(2);
    expect(mock.uniform2f).toHaveBeenCalledWith({ name: 'uResolution' }, 1440, 900);
    expect(mock.uniform3f).toHaveBeenCalledWith({ name: 'uTint' }, 12 / 255, 12 / 255, 14 / 255);

    pass.draw();
    expect(mock.useProgram).toHaveBeenCalledWith(pass.program);
    expect(mock.drawArrays).toHaveBeenCalledWith(mock.TRIANGLES, 0, 3);
    expect(FULLSCREEN_VERTEX_SHADER).toContain('#version 300 es');
    expect(FULLSCREEN_VERTEX_SHADER).toContain('gl_VertexID');

    pass.dispose();
    pass.dispose();
    expect(mock.deleteVertexArray).toHaveBeenCalledTimes(1);
    expect(mock.deleteProgram).toHaveBeenCalledTimes(1);
  });
});
