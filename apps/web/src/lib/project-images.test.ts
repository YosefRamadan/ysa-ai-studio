import { describe, expect, it } from 'vitest';
import type { ProjectContent } from '@ysa/content';
import { loadPublicImage, readImageDimensions, withProjectImageDimensions } from './project-images';
import type { ImageLoader } from './project-images';

function concat(...parts: Array<string | number[] | Uint8Array>): Uint8Array {
  const chunks = parts.map((part) =>
    typeof part === 'string' ? new TextEncoder().encode(part) : Uint8Array.from(part),
  );
  const output = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

function u32be(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function u32le(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
}

function u16be(value: number): number[] {
  return [(value >>> 8) & 0xff, value & 0xff];
}

function u16le(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff];
}

function riff(chunk: string, payload: number[]): Uint8Array {
  const padding = payload.length % 2;
  return concat(
    'RIFF',
    u32le(4 + 8 + payload.length + padding),
    'WEBP',
    chunk,
    u32le(payload.length),
    payload,
    new Array<number>(padding).fill(0),
  );
}

const PNG_1440x900 = concat(
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  [0, 0, 0, 13],
  'IHDR',
  u32be(1440),
  u32be(900),
  [8, 6, 0, 0, 0],
);

const JPEG_1280x720 = concat(
  [0xff, 0xd8],
  [0xff, 0xe0],
  u16be(16),
  'JFIF\0',
  [1, 1, 0, 0, 1, 0, 1, 0, 0],
  [0xff, 0xc0],
  u16be(17),
  [0x08],
  u16be(720),
  u16be(1280),
  [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1],
  [0xff, 0xd9],
);

const JPEG_PROGRESSIVE_640x480 = concat(
  [0xff, 0xd8],
  [0xff, 0xc2],
  u16be(17),
  [0x08],
  u16be(480),
  u16be(640),
  [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1],
  [0xff, 0xd9],
);

const VP8_1280x800 = riff('VP8 ', [
  0x00,
  0x00,
  0x00,
  0x9d,
  0x01,
  0x2a,
  ...u16le(1280),
  ...u16le(800),
]);

const VP8L_BITS = (799 & 0x3fff) | ((499 & 0x3fff) << 14);
const VP8L_800x500 = riff('VP8L', [0x2f, ...u32le(VP8L_BITS >>> 0)]);

const VP8X_1600x1000 = riff('VP8X', [0x00, 0x00, 0x00, 0x00, 0x3f, 0x06, 0x00, 0xe7, 0x03, 0x00]);

describe('readImageDimensions', () => {
  it('reads PNG IHDR dimensions (big-endian)', () => {
    expect(readImageDimensions(PNG_1440x900)).toEqual({ width: 1440, height: 900 });
  });

  it('reads baseline and progressive JPEG frame headers while skipping APP segments', () => {
    expect(readImageDimensions(JPEG_1280x720)).toEqual({ width: 1280, height: 720 });
    expect(readImageDimensions(JPEG_PROGRESSIVE_640x480)).toEqual({ width: 640, height: 480 });
  });

  it('reads WebP VP8 lossy, VP8L lossless and VP8X extended headers', () => {
    expect(readImageDimensions(VP8_1280x800)).toEqual({ width: 1280, height: 800 });
    expect(readImageDimensions(VP8L_800x500)).toEqual({ width: 800, height: 500 });
    expect(readImageDimensions(VP8X_1600x1000)).toEqual({ width: 1600, height: 1000 });
  });

  it('masks the VP8 scale bits and handles padding/filler bytes before markers', () => {
    const scaled = riff('VP8 ', [
      0x00,
      0x00,
      0x00,
      0x9d,
      0x01,
      0x2a,
      ...u16le(1280 | 0xc000),
      ...u16le(800 | 0xc000),
    ]);
    expect(readImageDimensions(scaled)).toEqual({ width: 1280, height: 800 });

    // Extra 0xFF fill bytes before the APP0 marker are legal JPEG padding.
    const padded = concat([0xff, 0xd8, 0xff, 0xff], JPEG_1280x720.slice(2));
    expect(readImageDimensions(padded)).toEqual({ width: 1280, height: 720 });
  });

  it('returns null for unknown, malformed, truncated or zero-sized inputs', () => {
    const noImage = [
      new Uint8Array(),
      concat('GIF89a', [1, 0, 1, 0]),
      concat('RIFF', u32le(4), 'WEBP'),
      concat('RIFF', u32le(30), 'WEBP', 'ABCD', u32le(10), new Array<number>(10).fill(0)),
      PNG_1440x900.slice(0, 23),
      concat(
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
        [0, 0, 0, 13],
        'IDAT',
        u32be(1),
        u32be(1),
      ),
      concat(PNG_1440x900.slice(0, 16), u32be(0)),
      concat([0xff, 0xd8, 0xff, 0xda], u16be(12), new Array<number>(10).fill(0)),
      JPEG_1280x720.slice(0, 24),
      concat([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x00, 0x00, 0x00]),
      concat(VP8_1280x800.slice(0, 19)),
      riff('VP8 ', [0x00, 0x00, 0x00, 0x00, 0x01, 0x2a, ...u16le(10), ...u16le(10)]),
      riff('VP8 ', [0x00, 0x00, 0x00, 0x9d, 0x01, 0x2a, ...u16le(0), ...u16le(10)]),
      riff('VP8L', [0x00, 0x00, 0x00, 0x00, 0x00]),
      riff('VP8L', [0x2f, 0x00]),
      riff('VP8X', [0x00, 0x00, 0x00]),
    ];
    for (const bytes of noImage) {
      expect(readImageDimensions(bytes)).toBeNull();
    }
  });
});

describe('loadPublicImage', () => {
  it('returns null for unsafe or non-/work paths and missing files', () => {
    for (const src of [
      '',
      '/work/../secret.webp',
      '/work/Atlas-light.webp',
      '/images/atlas.webp',
      'https://example.com/work/atlas.webp',
      '/work/atlas.webp',
      '/work/atlas.svg',
    ]) {
      expect(loadPublicImage(src), src).toBeNull();
    }
  });
});

describe('withProjectImageDimensions', () => {
  const baseProject: ProjectContent = {
    id: 'atlas-store',
    title: 'Atlas Store',
    status: 'live',
    statusLabel: 'Live',
    year: '2026',
    summary: 'A storefront.',
    screens: {
      desktop: {
        light: { src: '/work/atlas-desktop-light.png', alt: 'Desktop light' },
        dark: { src: '/work/atlas-desktop-dark.webp', alt: 'Desktop dark' },
      },
      mobile: {
        light: { src: '/work/atlas-mobile-light.jpg', alt: 'Mobile light' },
        dark: { src: '/work/atlas-mobile-dark.jpeg', alt: 'Mobile dark' },
      },
    },
  };

  it('hydrates readable screenshots and leaves unreadable ones without dimensions', () => {
    const files: Record<string, Uint8Array> = {
      '/work/atlas-desktop-light.png': PNG_1440x900,
      '/work/atlas-desktop-dark.webp': VP8_1280x800,
      '/work/atlas-mobile-light.jpg': JPEG_PROGRESSIVE_640x480,
    };
    const calls: string[] = [];
    const load: ImageLoader = (src) => {
      calls.push(src);
      return files[src] ?? null;
    };
    const [project] = withProjectImageDimensions([baseProject], load);
    expect(project?.screens?.desktop.light).toEqual({
      src: '/work/atlas-desktop-light.png',
      alt: 'Desktop light',
      width: 1440,
      height: 900,
    });
    expect(project?.screens?.desktop.dark).toMatchObject({ width: 1280, height: 800 });
    expect(project?.screens?.mobile.light).toMatchObject({ width: 640, height: 480 });
    expect(project?.screens?.mobile.dark).toEqual({
      src: '/work/atlas-mobile-dark.jpeg',
      alt: 'Mobile dark',
    });
    expect(project?.screens?.mobile.dark).not.toHaveProperty('width');
    expect(project?.screens?.mobile.dark).not.toHaveProperty('height');
    expect(calls).toHaveLength(4);
    // Original content stays untouched.
    expect(baseProject.screens?.desktop.light).not.toHaveProperty('width');
  });

  it('reuses cached dimensions, preserves existing sizes and skips projects without screens', () => {
    const shared = '/work/atlas-desktop-light.png';
    const withShared = {
      ...baseProject,
      screens: {
        desktop: {
          light: { src: shared, alt: 'Desktop light' },
          dark: { src: shared, alt: 'Desktop dark', width: 100, height: 50 },
        },
        mobile: baseProject.screens!.mobile,
      },
    };
    const plain: ProjectContent = {
      id: 'plain',
      title: 'Plain',
      status: 'concept',
      statusLabel: 'Concept',
      year: '2025',
      summary: 'No screens.',
    };
    const calls: string[] = [];
    const result = withProjectImageDimensions([withShared, plain], (src) => {
      calls.push(src);
      return src === shared ? PNG_1440x900 : null;
    });
    expect(result[0]?.screens?.desktop.light).toMatchObject({ width: 1440, height: 900 });
    expect(result[0]?.screens?.desktop.dark).toEqual({
      src: shared,
      alt: 'Desktop dark',
      width: 100,
      height: 50,
    });
    expect(calls.filter((src) => src === shared)).toHaveLength(1);
    expect(result[1]).toBe(plain);
  });
});
