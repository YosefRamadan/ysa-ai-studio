/**
 * Minimal WebGL2 helpers used by WebGL scenes (RFC-003).
 * Pure functions over a WebGL2RenderingContext — no DOM globals, easy to test
 * with a fake context and reusable by any scene.
 */

export class WebGLSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WebGLSetupError';
  }
}

/** Converts '#RRGGBB' to normalized [r, g, b] in 0..1 for shader uniforms. */
export function hexToRgb01(hex: string): [number, number, number] {
  const normalized = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`Expected a #RRGGBB hex color, received "${hex}".`);
  }
  return [
    parseInt(normalized.slice(0, 2), 16) / 255,
    parseInt(normalized.slice(2, 4), 16) / 255,
    parseInt(normalized.slice(4, 6), 16) / 255,
  ];
}

/** Clamps the backing store size for a device pixel ratio (caps DPR at 2). */
export function computeBackingSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
): { width: number; height: number; dpr: number } {
  const dpr = Math.min(Math.max(devicePixelRatio || 1, 1), 2);
  return {
    width: Math.max(1, Math.round(cssWidth * dpr)),
    height: Math.max(1, Math.round(cssHeight * dpr)),
    dpr,
  };
}

export function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new WebGLSetupError('Unable to allocate a WebGL shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'unknown shader compile error';
    gl.deleteShader(shader);
    throw new WebGLSetupError(`Shader compilation failed: ${log}`);
  }
  return shader;
}

export function linkProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  let fragment: WebGLShader;
  try {
    fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  } catch (error) {
    gl.deleteShader(vertex);
    throw error;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    throw new WebGLSetupError('Unable to allocate a WebGL program.');
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? 'unknown program link error';
    gl.deleteProgram(program);
    throw new WebGLSetupError(`Program link failed: ${log}`);
  }
  return program;
}

/** Fullscreen triangle generated from gl_VertexID — no vertex buffers required. */
export const FULLSCREEN_VERTEX_SHADER = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

/**
 * A compiled fullscreen shader pass with cached uniform locations.
 * Owns its program and (optionally) an empty VAO bound for attribute-less draws.
 */
export class FullscreenPass {
  readonly program: WebGLProgram;
  private readonly gl: WebGL2RenderingContext;
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();
  private vao: WebGLVertexArrayObject | null = null;
  private disposed = false;

  constructor(gl: WebGL2RenderingContext, fragmentSource: string, uniformNames: readonly string[]) {
    this.gl = gl;
    this.program = linkProgram(gl, FULLSCREEN_VERTEX_SHADER, fragmentSource);
    this.vao = gl.createVertexArray();
    for (const name of uniformNames) {
      this.uniforms.set(name, gl.getUniformLocation(this.program, name));
    }
  }

  use(): void {
    this.gl.useProgram(this.program);
  }

  setFloat(name: string, value: number): void {
    const location = this.uniforms.get(name);
    if (location) this.gl.uniform1f(location, value);
  }

  setVec2(name: string, x: number, y: number): void {
    const location = this.uniforms.get(name);
    if (location) this.gl.uniform2f(location, x, y);
  }

  setVec3(name: string, x: number, y: number, z: number): void {
    const location = this.uniforms.get(name);
    if (location) this.gl.uniform3f(location, x, y, z);
  }

  setColor(name: string, color: string): void {
    const [r, g, b] = hexToRgb01(color);
    this.setVec3(name, r, g, b);
  }

  /** Draws the fullscreen triangle. The viewport must be configured by the caller. */
  draw(): void {
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.vao) {
      this.gl.deleteVertexArray(this.vao);
      this.vao = null;
    }
    this.gl.deleteProgram(this.program);
  }
}
