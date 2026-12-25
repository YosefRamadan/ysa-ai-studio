import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ProjectContent, ProjectScreenshot } from '@ysa/content';

/**
 * Build-time screenshot dimensions for project cards.
 *
 * `data/projects.json` stores public paths under `/work/...` (uploaded through
 * Pages CMS). Reading the intrinsic width/height from the file headers lets
 * the static HTML reserve the right aspect ratio before images load. This
 * module uses Node APIs and is imported only by static Astro frontmatter —
 * never by a client island.
 */

export interface ImageDimensions {
  readonly width: number;
  readonly height: number;
}

export type ImageLoader = (src: string) => Uint8Array | null;

const MAX_DIMENSION = 100_000;
const ASSET_SRC_PATTERN = /^\/work\/([a-z0-9]+(?:-[a-z0-9]+)*\.(?:webp|png|jpe?g))$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function validDimensions(dimensions: ImageDimensions | null): ImageDimensions | null {
  if (!dimensions) return null;
  const { width, height } = dimensions;
  if (width <= 0 || height <= 0 || width > MAX_DIMENSION || height > MAX_DIMENSION) return null;
  return dimensions;
}

function matchesAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset < 0 || offset + text.length > bytes.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

function u16be(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset]! << 8) | bytes[offset + 1]!) >>> 0;
}

function u16le(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! | (bytes[offset + 1]! << 8)) >>> 0;
}

function u24le(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16)) >>> 0;
}

function u32be(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

function u32le(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
    0
  );
}

function parsePng(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 24) return null;
  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (bytes[index] !== PNG_SIGNATURE[index]) return null;
  }
  if (u32be(bytes, 8) !== 13 || !matchesAscii(bytes, 12, 'IHDR')) return null;
  return validDimensions({ width: u32be(bytes, 16), height: u32be(bytes, 20) });
}

function parseJpeg(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) return null;
    const marker = bytes[offset]!;
    offset += 1;
    // EOI or start-of-scan before a frame header means there is no image size.
    if (marker === 0xd9 || marker === 0xda) return null;
    // Standalone markers carry no length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (offset + 2 > bytes.length) return null;
    const length = u16be(bytes, offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if (JPEG_SOF_MARKERS.has(marker)) {
      if (length < 7) return null;
      // offset -> length (2), precision (1), height (2), width (2).
      return validDimensions({
        width: u16be(bytes, offset + 5),
        height: u16be(bytes, offset + 3),
      });
    }
    offset += length;
  }
  return null;
}

function parseWebp(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 20 || !matchesAscii(bytes, 0, 'RIFF') || !matchesAscii(bytes, 8, 'WEBP')) {
    return null;
  }
  const chunkSize = u32le(bytes, 16);
  const payload = 20;
  if (chunkSize < 1 || payload + chunkSize > bytes.length) return null;

  if (matchesAscii(bytes, 12, 'VP8 ')) {
    if (chunkSize < 10) return null;
    if (bytes[payload + 3] !== 0x9d || bytes[payload + 4] !== 0x01 || bytes[payload + 5] !== 0x2a) {
      return null;
    }
    return validDimensions({
      width: u16le(bytes, payload + 6) & 0x3fff,
      height: u16le(bytes, payload + 8) & 0x3fff,
    });
  }
  if (matchesAscii(bytes, 12, 'VP8L')) {
    if (chunkSize < 5 || bytes[payload] !== 0x2f) return null;
    const bits = u32le(bytes, payload + 1);
    return validDimensions({
      width: (bits & 0x3fff) + 1,
      height: ((bits >>> 14) & 0x3fff) + 1,
    });
  }
  if (matchesAscii(bytes, 12, 'VP8X')) {
    if (chunkSize < 10) return null;
    return validDimensions({
      width: u24le(bytes, payload + 4) + 1,
      height: u24le(bytes, payload + 7) + 1,
    });
  }
  return null;
}

/** Reads intrinsic dimensions from WebP (VP8/VP8L/VP8X), PNG or JPEG bytes. */
export function readImageDimensions(bytes: Uint8Array): ImageDimensions | null {
  return parsePng(bytes) ?? parseJpeg(bytes) ?? parseWebp(bytes);
}

function candidateWorkDirs(): string[] {
  const directories = [
    resolve(process.cwd(), 'public', 'work'),
    resolve(process.cwd(), 'apps', 'web', 'public', 'work'),
  ];
  try {
    directories.push(fileURLToPath(new URL('../../public/work/', import.meta.url)));
  } catch {
    // `import.meta.url` can be a non-file URL in some bundles; cwd candidates remain.
  }
  return directories;
}

/** Loads a `/work/<file>` asset from `apps/web/public/work`; null when missing. */
export function loadPublicImage(src: string): Uint8Array | null {
  const match = ASSET_SRC_PATTERN.exec(src);
  const filename = match?.[1];
  if (!filename) return null;
  const directory = candidateWorkDirs().find((candidate) => existsSync(candidate));
  if (!directory) return null;
  try {
    return new Uint8Array(readFileSync(resolve(directory, filename)));
  } catch {
    return null;
  }
}

/**
 * Returns project copies whose complete screenshots carry intrinsic dimensions
 * when the files can be read. Unreadable/missing files keep the attributes
 * omitted; the CSS aspect-ratio fallback handles those cards.
 */
export function withProjectImageDimensions(
  projects: readonly ProjectContent[],
  load: ImageLoader = loadPublicImage,
): ProjectContent[] {
  const cache = new Map<string, ImageDimensions | null>();

  const hydrate = (shot: ProjectScreenshot): ProjectScreenshot => {
    if (shot.width !== undefined && shot.height !== undefined) return shot;
    if (!cache.has(shot.src)) {
      const bytes = load(shot.src);
      cache.set(shot.src, bytes ? readImageDimensions(bytes) : null);
    }
    const dimensions = cache.get(shot.src) ?? null;
    return dimensions ? { ...shot, width: dimensions.width, height: dimensions.height } : shot;
  };

  return projects.map((project) => {
    const { screens } = project;
    if (!screens) return project;
    return {
      ...project,
      screens: {
        desktop: {
          light: hydrate(screens.desktop.light),
          dark: hydrate(screens.desktop.dark),
        },
        mobile: {
          light: hydrate(screens.mobile.light),
          dark: hydrate(screens.mobile.dark),
        },
      },
    };
  });
}
