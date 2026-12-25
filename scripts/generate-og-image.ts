/**
 * Generates the static Open Graph / social share image from the brand SSOT.
 * Run once (or after brand changes): `npm run og:image`.
 * Output: apps/web/public/og/og-default.png (1200 × 630).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BRAND_COLORS, BRAND_GEOMETRY } from '../packages/design-engine/src/index';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../apps/web/public/og');
const outFile = resolve(outDir, 'og-default.png');

const polygons = BRAND_GEOMETRY.polygons
  .map(
    (polygon) =>
      `<polygon points="${polygon.points}" fill="${
        polygon.id === 'diagonal-middle' ? BRAND_COLORS.electricViolet : BRAND_COLORS.softWhite
      }" />`,
  )
  .join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glow" cx="72%" cy="46%" r="52%">
      <stop offset="0%" stop-color="#7C5CFF" stop-opacity="0.55" />
      <stop offset="45%" stop-color="#3A2A86" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#0A0A12" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#08080C" />
      <stop offset="60%" stop-color="#0E0D1A" />
      <stop offset="100%" stop-color="#0A0A12" />
    </linearGradient>
    <linearGradient id="line" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#B7A6FF" stop-opacity="0" />
      <stop offset="50%" stop-color="#B7A6FF" stop-opacity="0.9" />
      <stop offset="100%" stop-color="#B7A6FF" stop-opacity="0" />
    </linearGradient>
    <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse">
      <path d="M 64 0 L 0 0 0 64" fill="none" stroke="#7C5CFF" stroke-opacity="0.16" stroke-width="1" />
    </pattern>
    <linearGradient id="floorFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0A0A12" stop-opacity="0" />
      <stop offset="100%" stop-color="#0A0A12" stop-opacity="0.95" />
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#sky)" />
  <rect width="1200" height="630" fill="url(#glow)" />

  <!-- horizon + perspective floor -->
  <rect x="0" y="404" width="1200" height="2" fill="url(#line)" opacity="0.75" />
  <rect x="0" y="406" width="1200" height="224" fill="url(#grid)" opacity="0.65" />
  <rect x="0" y="406" width="1200" height="224" fill="url(#floorFade)" />

  <!-- brand mark -->
  <g transform="translate(88 96) scale(1.12)">${polygons}</g>
  <text x="88" y="318" font-family="Arial, Helvetica, sans-serif" font-size="96" font-weight="700" letter-spacing="-2" fill="#F5F5F7">YSA <tspan font-family="Consolas, 'Courier New', monospace" font-size="34" font-weight="400" letter-spacing="10" fill="#ABABB8">STUDIO</tspan></text>
  <text x="90" y="374" font-family="Arial, Helvetica, sans-serif" font-size="30" fill="#B7A6FF" letter-spacing="0.5">Digital presence, engineered.</text>
  <text x="90" y="566" font-family="Consolas, 'Courier New', monospace" font-size="19" fill="#8E8E9A" letter-spacing="4">DESIGN · MOTION · ENGINEERING — EN / AR</text>
  <circle cx="836" cy="382" r="46" fill="#E9E4FF" opacity="0.92" />
  <circle cx="836" cy="382" r="92" fill="none" stroke="#B7A6FF" stroke-opacity="0.55" stroke-width="2" />
  <circle cx="836" cy="382" r="156" fill="none" stroke="#7C5CFF" stroke-opacity="0.3" stroke-width="2" />
</svg>`;

mkdirSync(outDir, { recursive: true });
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(outFile);
writeFileSync(resolve(outDir, 'og-default.svg'), svg, 'utf8');
console.log(`[og] wrote ${outFile}`);
