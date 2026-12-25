/**
 * Procedural WebGL2 hero shader — "Signal Horizon" (ADR-0003).
 *
 * One fullscreen triangle, no textures, no geometry buffers, no three.js.
 * Everything is computed from gl_VertexID + a handful of uniforms. Colors come
 * from the active theme's scene tokens (see palette.ts), and the shader uses
 * mix() rather than additive light so the same code reads correctly on both
 * dark (Obsidian) and light (Slate) palettes.
 *
 * Atmosphere notes (visual upgrade):
 *  - `breath` (~31 s) and `orbPulse` (~26 s) are deliberately slower than the
 *    page rhythm: the scene breathes, it never performs.
 *  - Bloom is layered (wide dispersion → halo → hot core → thin anamorphic
 *    streak), all mixed with uLight/uDust so both themes stay balanced.
 *  - Fog is two drifting fbm layers; the grid eases toward the light; dust
 *    drifts at roughly half its previous speed and density.
 *  - `uDir` mirrors the light, the pointer parallax and the floor horizon
 *    together for RTL, so the Arabic hero is the same composition mirrored.
 */

export const HERO_UNIFORMS = Object.freeze([
  'uTime',
  'uResolution',
  'uPointer',
  'uDir',
  'uBase',
  'uHorizon',
  'uGrid',
  'uLight',
  'uDust',
] as const);

export const HERO_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uDir;
uniform vec3 uBase;
uniform vec3 uHorizon;
uniform vec3 uGrid;
uniform vec3 uLight;
uniform vec3 uDust;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return v;
}

// Anti-aliased unit grid using screen-space derivatives (WebGL2 core).
float gridLines(vec2 coord) {
  vec2 d = abs(fract(coord - 0.5) - 0.5) / fwidth(coord);
  return 1.0 - min(min(d.x, d.y), 1.0);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = uTime;

  // Two very slow oscillators: one for the whole atmosphere, one for the light.
  float breath = 0.5 + 0.5 * sin(t * 0.2);
  float lightPulse = 0.5 + 0.5 * sin(t * 0.24 + 0.8);

  float horizonY = -0.07;
  // Pointer parallax is rotated into the composition's direction so the light
  // leans the same way, relative to the layout, in LTR and RTL.
  float mirX = uPointer.x * uDir;
  float orbX = 0.165 * aspect * uDir + uPointer.x * 0.03 * uDir;
  vec2 orbPos = vec2(orbX, horizonY + 0.02 + uPointer.y * 0.024);
  vec2 dOrb = p - orbPos;
  float dist = length(dOrb);

  // Sky -> horizon wash.
  float sky = smoothstep(horizonY + 0.38, horizonY, p.y);
  vec3 col = mix(uBase, uHorizon, sky * (0.86 + 0.1 * breath));

  // Drifting fog: a tighter layer for texture and a wide layer for banks.
  float fogA = fbm(vec2(p.x * 1.6 + mirX * 0.18 + t * 0.009, p.y * 2.5 - t * 0.013));
  float fogB = fbm(vec2(p.x * 0.85 - mirX * 0.11 - t * 0.005 + 4.0, p.y * 1.35 + t * 0.007 + 2.0));
  float fogMask = smoothstep(horizonY - 0.55, horizonY + 0.08, p.y);
  float fogMix = clamp((fogA - 0.3) * 0.55 + (fogB - 0.35) * 0.45, 0.0, 1.0);
  col = mix(col, uLight, fogMix * fogMask * (0.15 + 0.07 * breath));

  // Low haze resting on the horizon.
  float haze = exp(-abs(p.y - horizonY - 0.02) * 13.0) * (0.13 + 0.05 * breath);
  col = mix(col, uLight, clamp(haze, 0.0, 1.0));

  // Horizon line.
  col = mix(col, uLight, exp(-abs(p.y - horizonY) * 46.0) * 0.58);

  // Layered bloom of the light source: wide dispersion, halo, hot core.
  float spread = 1.0 + 0.07 * (lightPulse - 0.5);
  float wide = exp(-dist * 3.1 / spread) * 0.26;
  float halo = exp(-dist * 7.2 / spread) * 0.3;
  float core = exp(-dist * 15.0) * 0.34;
  float bloom = (wide + halo + core) * (0.9 + 0.12 * breath);
  col = mix(col, uLight, clamp(bloom, 0.0, 1.0));

  // Thin horizontal anamorphic streak — a lens hint, not a flare.
  float streakHalo = exp(-abs(dOrb.x) * 1.9) * exp(-abs(dOrb.y) * 46.0) * (0.2 + 0.07 * breath);
  col = mix(col, uLight, clamp(streakHalo, 0.0, 1.0));

  // Hot core keeps pure white out of the frame.
  col = mix(col, uDust, smoothstep(0.055, 0.016, dist) * 0.92);

  // Slow expanding pulse ring (~36 s between waves).
  float ringPhase = fract(t * 0.028);
  float ringR = ringPhase * 1.35;
  float ringFade = 1.0 - ringPhase;
  ringFade *= ringFade;
  col = mix(col, uGrid, clamp(exp(-abs(dist - ringR) * 70.0) * ringFade * 0.42, 0.0, 1.0));

  // ---- Perspective floor ----
  // Derivatives are evaluated in uniform control flow: the grid math runs for
  // every fragment and is masked to the floor afterwards.
  float depth = max(horizonY - p.y, 0.0);
  float z = 1.0 / (depth + 0.055);
  vec2 worldCoord = vec2((p.x - orbX * 0.35) * z * 0.42, z * 0.3 + t * 0.34);
  float grid = gridLines(worldCoord);
  float floorMask = smoothstep(horizonY + 0.001, horizonY - 0.005, p.y);
  float nearFade = smoothstep(0.0, 0.08, depth);
  float bottomFade = 1.0 - smoothstep(0.34, 0.52, depth);
  // The floor responds to the light: brighter lanes near the source, breathing gently.
  float orbBoost = (0.26 + exp(-abs(p.x - orbX) * 1.7) * 0.84) * (0.92 + 0.08 * breath);
  col = mix(col, uGrid, clamp(grid * floorMask * nearFade * bottomFade * orbBoost, 0.0, 0.85));

  // Reflection streak under the light source.
  float shimmer = valueNoise(vec2(p.x * 36.0, t * 0.85));
  float streak = exp(-abs(p.x - orbX) * 8.0) * exp(-depth * 5.0) * (0.55 + 0.45 * shimmer);
  col = mix(col, uLight, clamp(streak * floorMask * 0.5, 0.0, 1.0));

  // ---- Floating dust motes above the horizon ----
  vec2 dustUv =
    vec2(p.x + mirX * 0.07, p.y + uPointer.y * 0.04) * vec2(7.0, 8.0) + vec2(t * 0.022, -t * 0.014);
  vec2 cell = floor(dustUv);
  vec2 local = fract(dustUv) - 0.5;
  float rnd = hash21(cell);
  vec2 offset = (vec2(hash21(cell + 11.3), hash21(cell + 23.7)) - 0.5) * 0.55;
  float radius = mix(0.03, 0.085, hash21(cell + 5.9));
  float twinkle = 0.7 + 0.3 * sin(t * (0.3 + rnd * 0.8) + rnd * 6.2831);
  float spark = smoothstep(radius, 0.0, length(local - offset)) * step(0.78, rnd) * twinkle;
  float dustMask = smoothstep(horizonY - 0.04, horizonY + 0.24, p.y) * (0.86 + 0.14 * breath);
  col = mix(col, uDust, clamp(spark * dustMask * 0.62, 0.0, 1.0));

  // Vignette, fine film grain and a ceiling that keeps pure white out of the frame.
  float vignette = smoothstep(1.22, 0.34, length(p * vec2(0.82, 1.0)));
  col *= mix(0.52, 1.0, vignette);
  float grain = (hash21(uv * uResolution + fract(t * 0.45) * 97.3) - 0.5) * 0.034;
  col += grain;
  col = clamp(col, vec3(0.0), vec3(0.93));

  outColor = vec4(col, 1.0);
}
`;
