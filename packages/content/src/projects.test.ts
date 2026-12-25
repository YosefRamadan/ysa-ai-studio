import { describe, expect, it } from 'vitest';
import { CONTENT, getContent, getProjects } from './index';
import {
  FLAGSHIP_PROJECT_ID,
  PROJECTS_FILE_VERSION,
  PROJECT_LIMITS,
  PROJECT_LAYER_IDS,
  PROJECT_STATUSES,
  assembleProjects,
  buildProjectContent,
  isProjectLayerId,
  isProjectStatus,
  isSupportedProjectsFileVersion,
  normalizeProjectText,
  normalizeProjectWebsite,
  parseProjectsFile,
} from './projects';
import type {
  LocalizedText,
  ProjectLayerRecord,
  ProjectRecord,
  ProjectScreensRecord,
} from './projects';

const ARABIC = /[\u0600-\u06FF]/;

const SCREENS: ProjectScreensRecord = {
  desktop: {
    light: '/work/atlas-desktop-light.webp',
    dark: '/work/atlas-desktop-dark.png',
  },
  mobile: {
    light: '/work/atlas-mobile-light.jpg',
    dark: '/work/atlas-mobile-dark.jpeg',
  },
};

const LAYER: ProjectLayerRecord = {
  id: 'system',
  label: { en: 'System', ar: 'النظام' },
  caption: { en: 'A calm system.', ar: 'نظام هادئ.' },
};

function project(overrides: Partial<ProjectRecord> & { id: string }): ProjectRecord {
  return {
    status: 'live',
    year: '2026',
    title: { en: 'Atlas Store', ar: 'متجر أطلس' },
    summary: {
      en: 'A bilingual storefront for a local shop.',
      ar: 'واجهة متجر ثنائية اللغة لمتجر محلي.',
    },
    ...overrides,
  };
}

/** Raw (possibly invalid) project entry used to exercise parser tolerance. */
function rawProject(overrides: Record<string, unknown>): Record<string, unknown> {
  return { ...project({ id: 'raw-entry' }), ...overrides };
}

function file(projects: unknown[], version: unknown = PROJECTS_FILE_VERSION) {
  return { version, projects };
}

describe('file version and statuses', () => {
  it('accepts only projects.json version 4', () => {
    expect(PROJECTS_FILE_VERSION).toBe(4);
    expect(isSupportedProjectsFileVersion(4)).toBe(true);
    for (const value of [undefined, null, 0, 1, 2, 3, 5, '4', {}, []]) {
      expect(isSupportedProjectsFileVersion(value), JSON.stringify(value)).toBe(false);
    }
  });

  it('exposes the fixed status, layer and social platform vocabulary', () => {
    expect([...PROJECT_STATUSES]).toEqual(['live', 'in-progress', 'concept', 'archived']);
    expect([...PROJECT_LAYER_IDS]).toEqual(['system', 'motion', 'bilingual', 'performance']);
    for (const status of PROJECT_STATUSES) expect(isProjectStatus(status)).toBe(true);
    expect(isProjectStatus('case-study')).toBe(false);
    expect(isProjectStatus('published')).toBe(false);
    for (const id of PROJECT_LAYER_IDS) expect(isProjectLayerId(id)).toBe(true);
    expect(isProjectLayerId('security')).toBe(false);
    expect(PROJECT_LIMITS.websiteMax).toBe(2048);
  });

  it('rejects files with an unsupported or missing version', () => {
    expect(() => parseProjectsFile({})).toThrow(/Unsupported projects\.json version/);
    expect(() => parseProjectsFile({ version: 3, projects: [] })).toThrow(/Expected version 4/);
    expect(() => parseProjectsFile({ version: '4', projects: [] })).toThrow(
      /Unsupported projects\.json version/,
    );
    expect(() => parseProjectsFile(file([project({ id: 'atlas-store' })], 2))).toThrow();
  });

  it('returns an empty list for malformed file payloads without a valid list', () => {
    expect(parseProjectsFile(null)).toEqual([]);
    expect(parseProjectsFile('nope')).toEqual([]);
    expect(parseProjectsFile([])).toEqual([]);
    expect(parseProjectsFile({ version: 4 })).toEqual([]);
    expect(parseProjectsFile({ version: 4, projects: 'nope' })).toEqual([]);
    expect(parseProjectsFile(file([]))).toEqual([]);
  });
});

describe('normalizeProjectText', () => {
  it('trims, removes NUL characters and enforces limits', () => {
    expect(normalizeProjectText('  Hello\u0000  ', 80, true)).toBe('Hello');
    expect(normalizeProjectText('   ', 80, true)).toBeNull();
    expect(normalizeProjectText('a'.repeat(81), 80, true)).toBeNull();
    expect(normalizeProjectText('a'.repeat(80), 80, true)).toHaveLength(80);
    expect(normalizeProjectText(42, 80, true)).toBeNull();
  });

  it('collapses whitespace for single-line fields and keeps paragraphs otherwise', () => {
    expect(normalizeProjectText('Line one\n  line two', 80, true)).toBe('Line one line two');
    expect(normalizeProjectText('Para one\r\n\r\n\r\n\r\nPara two', 2000, false)).toBe(
      'Para one\n\nPara two',
    );
  });
});

describe('normalizeProjectWebsite', () => {
  it('treats missing or empty input as no website and normalizes http/https URLs', () => {
    expect(normalizeProjectWebsite(undefined)).toEqual({ ok: true, value: null });
    expect(normalizeProjectWebsite(null)).toEqual({ ok: true, value: null });
    expect(normalizeProjectWebsite('   ')).toEqual({ ok: true, value: null });
    expect(normalizeProjectWebsite('  https://atlas-store.example/shop  ')).toEqual({
      ok: true,
      value: 'https://atlas-store.example/shop',
    });
    expect(normalizeProjectWebsite('http://atlas-store.example')).toEqual({
      ok: true,
      value: 'http://atlas-store.example/',
    });
    expect(normalizeProjectWebsite('HTTPS://Atlas-Store.example/Path?x=1#top')).toEqual({
      ok: true,
      value: 'https://atlas-store.example/Path?x=1#top',
    });
  });

  it('rejects non-http, malformed, whitespace-containing and overlong values', () => {
    for (const value of [
      'javascript:alert(1)',
      'data:text/html,hi',
      'ftp://atlas-store.example',
      'mailto:owner@atlas-store.example',
      'atlas-store.example',
      'https://atlas-store.example/a b',
      'https://atlas-store.example/a\nb',
      'https://',
      42,
      {},
      `https://atlas-store.example/${'a'.repeat(PROJECT_LIMITS.websiteMax)}`,
    ]) {
      expect(normalizeProjectWebsite(value), JSON.stringify(value)).toEqual({ ok: false });
    }
  });
});

describe('parseProjectsFile: entries', () => {
  it('parses a complete project with every optional field and normalizes its copy', () => {
    const parsed = parseProjectsFile(
      file([
        {
          id: 'atlas-store',
          status: 'live',
          year: ' 2026 ',
          title: { en: '  Atlas   Store ', ar: ' متجر أطلس ' },
          subtitle: { en: ' Shop ', ar: ' متجر ' },
          client: { en: '  Atlas   Company ', ar: ' شركة أطلس ' },
          statusLabel: { en: ' Launched ', ar: ' تم الإطلاق ' },
          summary: { en: 'Line one\r\n\r\n\r\n\r\nLine two', ar: ' سطر أول\n\nسطر ثاني ' },
          website: '  https://atlas-store.example/shop  ',
          highlights: { en: [' Fast ', ' Accessible '], ar: [' سريع ', ' سهل '] },
          stack: { en: ['Astro', 'React 19'], ar: ['Astro', 'React 19'] },
          layers: [
            {
              id: 'system',
              label: { en: ' System ', ar: ' النظام ' },
              caption: { en: ' Static shell. ', ar: ' هيكل ثابت. ' },
            },
          ],
          desktop: {
            light: '/work/atlas-desktop-light.webp',
            dark: '/work/atlas-desktop-dark.png',
          },
          mobile: {
            light: '/work/atlas-mobile-light.jpg',
            dark: '/work/atlas-mobile-dark.jpeg',
          },
          ignoredUnknownKey: 'not persisted',
        },
      ]),
    );
    expect(parsed).toHaveLength(1);
    const record = parsed[0];
    expect(record).toEqual({
      id: 'atlas-store',
      status: 'live',
      year: '2026',
      title: { en: 'Atlas Store', ar: 'متجر أطلس' },
      subtitle: { en: 'Shop', ar: 'متجر' },
      client: { en: 'Atlas Company', ar: 'شركة أطلس' },
      statusLabel: { en: 'Launched', ar: 'تم الإطلاق' },
      summary: { en: 'Line one\n\nLine two', ar: 'سطر أول\n\nسطر ثاني' },
      website: 'https://atlas-store.example/shop',
      highlights: { en: ['Fast', 'Accessible'], ar: ['سريع', 'سهل'] },
      stack: { en: ['Astro', 'React 19'], ar: ['Astro', 'React 19'] },
      layers: [
        {
          id: 'system',
          label: { en: 'System', ar: 'النظام' },
          caption: { en: 'Static shell.', ar: 'هيكل ثابت.' },
        },
      ],
      screens: {
        desktop: {
          light: '/work/atlas-desktop-light.webp',
          dark: '/work/atlas-desktop-dark.png',
        },
        mobile: {
          light: '/work/atlas-mobile-light.jpg',
          dark: '/work/atlas-mobile-dark.jpeg',
        },
      },
    });
    expect(record).not.toHaveProperty('ignoredUnknownKey');
    expect(record).not.toHaveProperty('createdAt');
    expect(record?.screens?.desktop.light).not.toHaveProperty('width');
    expect(Object.isFrozen(record)).toBe(true);
    expect(Object.isFrozen(record?.title)).toBe(true);
    expect(Object.isFrozen(record?.highlights?.en)).toBe(true);
    expect(Object.isFrozen(record?.screens)).toBe(true);
    expect(Object.isFrozen(record?.layers?.[0])).toBe(true);
  });

  it('drops entries with invalid required fields and keeps valid ones', () => {
    const validTitle: LocalizedText = { en: 'Valid', ar: 'صالح' };
    const raw = [
      'not an object',
      null,
      { ...project({ id: 'bad-id' }), id: 'Bad ID' },
      { ...project({ id: 'bad-id' }), id: 'atlas_store' },
      project({ id: 'a'.repeat(PROJECT_LIMITS.idMax + 1) }),
      { ...project({ id: 'no-id' }), id: undefined },
      project({ id: 'bad-status', status: 'published' as never }),
      project({ id: 'bad-year-short', year: '26' }),
      project({ id: 'bad-year-text', year: 'abcd' }),
      { ...project({ id: 'bad-year-number' }), year: 2026 },
      project({ id: 'missing-title-ar', title: { en: 'Only English', ar: '  ' } }),
      project({ id: 'missing-title', title: undefined as never }),
      project({ id: 'missing-summary', summary: { en: '', ar: 'ملخص' } }),
      project({ id: 'summary-missing-ar', summary: { en: 'Summary' } as never }),
      project({ id: 'long-title', title: { en: 'a'.repeat(81), ar: validTitle.ar } }),
      project({ id: 'long-summary', summary: { en: 'a'.repeat(2001), ar: validTitle.ar } }),
      project({ id: 'atlas-store', client: { en: 'Atlas Company', ar: 'شركة أطلس' } }),
      project({ id: 'noor-clinic', status: 'in-progress', year: '2025' }),
    ];
    const parsed = parseProjectsFile(file(raw));
    expect(parsed.map((entry) => entry.id)).toEqual(['atlas-store', 'noor-clinic']);
    expect(parsed[1]).toMatchObject({
      id: 'noor-clinic',
      status: 'in-progress',
      year: '2025',
    });
    expect(parsed[0]?.client?.en).toBe('Atlas Company');
  });

  it('keeps the first valid entry for duplicate ids', () => {
    const parsed = parseProjectsFile(
      file([
        project({ id: 'atlas-store', title: { en: 'First', ar: 'الأول' } }),
        project({ id: 'atlas-store', title: { en: 'Duplicate', ar: 'مكرر' } }),
        project({ id: 'noor-clinic', status: 'published' as never }),
        project({ id: 'noor-clinic', title: { en: 'Noor Clinic', ar: 'عيادة نور' } }),
        project({ id: 'noor-clinic', title: { en: 'Second Noor', ar: 'نور الثاني' } }),
      ]),
    );
    expect(parsed.map((entry) => entry.id)).toEqual(['atlas-store', 'noor-clinic']);
    expect(parsed[0]?.title.en).toBe('First');
    expect(parsed[1]?.title.en).toBe('Noor Clinic');
  });

  it('omits incomplete or invalid optional fields individually instead of dropping the project', () => {
    const parsed = parseProjectsFile(
      file([
        {
          id: 'partial',
          status: 'in-progress',
          year: '2025',
          title: { en: 'Partial Project', ar: 'مشروع جزئي' },
          summary: { en: 'Still valid.', ar: 'لا يزال صالحًا.' },
          subtitle: { en: 'Only English' },
          client: { en: '   ', ar: 'شركة' },
          statusLabel: { en: 'Live', ar: '' },
          website: 'javascript:alert(1)',
          highlights: { en: ['One'], ar: [] },
          stack: { en: ['Astro', 5], ar: ['Astro', ''] },
          layers: 'nope',
          desktop: { light: '/work/partial-desktop-light.webp' },
          mobile: {
            light: '/work/partial-mobile-light.webp',
            dark: '/work/partial-mobile-dark.webp',
          },
        },
        {
          id: 'bad-website',
          status: 'live',
          year: '2026',
          title: { en: 'Valid', ar: 'صالح' },
          summary: { en: 'Kept.', ar: 'محفوظ.' },
          website: 'atlas-store.example',
        },
      ]),
    );
    expect(parsed.map((entry) => entry.id)).toEqual(['partial', 'bad-website']);
    expect(parsed[0]).toEqual({
      id: 'partial',
      status: 'in-progress',
      year: '2025',
      title: { en: 'Partial Project', ar: 'مشروع جزئي' },
      summary: { en: 'Still valid.', ar: 'لا يزال صالحًا.' },
    });
    for (const key of [
      'subtitle',
      'client',
      'statusLabel',
      'website',
      'highlights',
      'stack',
      'layers',
      'screens',
    ]) {
      expect(parsed[0], key).not.toHaveProperty(key);
    }
    expect(parsed[1]).toEqual({
      id: 'bad-website',
      status: 'live',
      year: '2026',
      title: { en: 'Valid', ar: 'صالح' },
      summary: { en: 'Kept.', ar: 'محفوظ.' },
    });
  });
});

describe('parseProjectsFile: optional collections', () => {
  it('enforces list limits and requires both languages for highlights and stack', () => {
    const eightHighlights = Array.from({ length: PROJECT_LIMITS.highlightsMax }, (_, i) => `H${i}`);
    const twelveStack = Array.from({ length: PROJECT_LIMITS.stackMax }, (_, i) => `S${i}`);
    const parsed = parseProjectsFile(
      file([
        project({
          id: 'full-lists',
          highlights: { en: eightHighlights, ar: eightHighlights },
          stack: { en: twelveStack, ar: twelveStack },
        }),
        project({
          id: 'too-many-highlights',
          highlights: { en: [...eightHighlights, 'extra'], ar: eightHighlights },
        }),
        project({
          id: 'too-many-stack',
          stack: { en: twelveStack, ar: [...twelveStack, 'extra'] },
        }),
        project({
          id: 'long-item',
          highlights: {
            en: ['ok', 'a'.repeat(PROJECT_LIMITS.listItemMax + 1)],
            ar: ['جيد', 'طويل'],
          },
        }),
        project({
          id: 'blank-item',
          stack: { en: ['Astro', '  '], ar: ['Astro', '  '] },
        }),
        rawProject({
          id: 'wrong-shape',
          highlights: { en: 'One', ar: ['واحد'] },
        }),
        rawProject({
          id: 'missing-ar',
          stack: { en: ['Astro'] },
        }),
      ]),
    );
    expect(parsed[0]?.highlights?.en).toHaveLength(8);
    expect(parsed[0]?.stack?.ar).toHaveLength(12);
    for (const id of [
      'too-many-highlights',
      'too-many-stack',
      'long-item',
      'blank-item',
      'wrong-shape',
      'missing-ar',
    ]) {
      const record = parsed.find((entry) => entry.id === id);
      expect(record?.highlights, `${id} highlights`).toBeUndefined();
      expect(record?.stack, `${id} stack`).toBeUndefined();
    }
  });

  it('filters, dedupes and localizes layers, keeping at most four', () => {
    const layer = (id: unknown, label: unknown, caption: unknown) => ({ id, label, caption });
    const en = (text: string) => ({ en: text, ar: `عربي ${text}` });
    const parsed = parseProjectsFile(
      file([
        rawProject({
          id: 'with-layers',
          layers: [
            layer('system', en('System'), en('Shell')),
            layer('motion', en('Motion'), en('Loop')),
            layer('system', en('Duplicate system'), en('Duplicate')),
            layer('unknown', en('Unknown'), en('Unknown')),
            layer('bilingual', { en: 'Bilingual', ar: '  ' }, en('RTL')),
            layer('bilingual', en('Bilingual'), { en: 'RTL caption' }),
            layer('bilingual', en('Bilingual'), en('RTL copy')),
            layer('performance', en('Performance'), en('Fast')),
            { id: 'motion', label: 'not localized', caption: en('Loop') },
            'not an object',
          ],
        }),
        rawProject({
          id: 'layers-all-invalid',
          layers: [
            layer('unknown', en('Unknown'), en('Unknown')),
            layer('system', en(''), en('Shell')),
          ],
        }),
        rawProject({ id: 'layers-not-list', layers: { id: 'system' } }),
      ]),
    );
    const withLayers = parsed.find((entry) => entry.id === 'with-layers');
    expect(withLayers?.layers?.map((entry) => entry.id)).toEqual([
      'system',
      'motion',
      'bilingual',
      'performance',
    ]);
    expect(withLayers?.layers?.[0]?.label).toEqual({ en: 'System', ar: 'عربي System' });
    expect(withLayers?.layers?.[2]?.caption).toEqual({
      en: 'RTL copy',
      ar: 'عربي RTL copy',
    });
    expect(parsed.find((entry) => entry.id === 'layers-all-invalid')).not.toHaveProperty('layers');
    expect(parsed.find((entry) => entry.id === 'layers-not-list')).not.toHaveProperty('layers');
  });

  it('includes screenshots only when desktop and mobile light/dark pairs are complete and safe', () => {
    const parsed = parseProjectsFile(
      file([
        rawProject({ id: 'with-screens', desktop: SCREENS.desktop, mobile: SCREENS.mobile }),
        rawProject({ id: 'missing-desktop', mobile: SCREENS.mobile }),
        rawProject({
          id: 'missing-mobile',
          desktop: SCREENS.desktop,
          mobile: { light: SCREENS.mobile.light },
        }),
        rawProject({
          id: 'missing-dark',
          desktop: { light: SCREENS.desktop.light },
          mobile: SCREENS.mobile,
        }),
        rawProject({
          id: 'traversal',
          desktop: { ...SCREENS.desktop, light: '/work/../secret.webp' },
          mobile: SCREENS.mobile,
        }),
        rawProject({
          id: 'absolute-url',
          desktop: { ...SCREENS.desktop, light: 'https://example.com/a.webp' },
          mobile: SCREENS.mobile,
        }),
        rawProject({
          id: 'uppercase',
          desktop: { ...SCREENS.desktop, light: '/work/Atlas-light.webp' },
          mobile: SCREENS.mobile,
        }),
        rawProject({
          id: 'wrong-folder',
          desktop: { ...SCREENS.desktop, dark: '/images/atlas.webp' },
          mobile: SCREENS.mobile,
        }),
        rawProject({
          id: 'wrong-extension',
          desktop: { ...SCREENS.desktop, dark: '/work/atlas.svg' },
          mobile: SCREENS.mobile,
        }),
        rawProject({
          id: 'underscore-name',
          desktop: { ...SCREENS.desktop, dark: '/work/atlas_dark.webp' },
          mobile: SCREENS.mobile,
        }),
      ]),
    );
    expect(parsed.find((entry) => entry.id === 'with-screens')?.screens).toEqual(SCREENS);
    for (const id of [
      'missing-desktop',
      'missing-mobile',
      'missing-dark',
      'traversal',
      'absolute-url',
      'uppercase',
      'wrong-folder',
      'wrong-extension',
      'underscore-name',
    ]) {
      const record = parsed.find((entry) => entry.id === id);
      expect(record, id).toBeDefined();
      expect(record?.screens, id).toBeUndefined();
    }
  });

  it('accepts every allowed screenshot extension', () => {
    const parsed = parseProjectsFile(
      file([
        rawProject({
          id: 'extensions',
          desktop: { light: '/work/shot-a.webp', dark: '/work/shot-b.png' },
          mobile: { light: '/work/shot-c.jpg', dark: '/work/shot-d.jpeg' },
        }),
      ]),
    );
    expect(parsed[0]?.screens).toEqual({
      desktop: { light: '/work/shot-a.webp', dark: '/work/shot-b.png' },
      mobile: { light: '/work/shot-c.jpg', dark: '/work/shot-d.jpeg' },
    });
  });
});

describe('project presentation', () => {
  const enWork = getContent('en').work;
  const arWork = getContent('ar').work;

  it('maps a full project to localized public content', () => {
    const record = project({
      id: 'atlas-store',
      status: 'in-progress',
      subtitle: { en: 'Shop', ar: 'متجر' },
      client: { en: 'Atlas Company', ar: 'شركة أطلس' },
      statusLabel: { en: 'Beta', ar: 'تجريبي' },
      website: 'https://atlas-store.example/',
      highlights: { en: ['Fast'], ar: ['سريع'] },
      stack: { en: ['Astro'], ar: ['Astro'] },
      layers: [LAYER],
      screens: SCREENS,
    });
    const en = buildProjectContent(record, enWork, 'en');
    const ar = buildProjectContent(record, arWork, 'ar');

    expect(en).toMatchObject({
      id: 'atlas-store',
      title: 'Atlas Store',
      subtitle: 'Shop',
      status: 'in-progress',
      statusLabel: 'Beta',
      year: '2026',
      summary: record.summary.en,
      client: 'Atlas Company',
      highlights: ['Fast'],
      stack: ['Astro'],
      layers: [{ id: 'system', label: 'System', caption: 'A calm system.' }],
      link: { label: 'Visit website', href: 'https://atlas-store.example/' },
    });
    expect(ar).toMatchObject({
      id: 'atlas-store',
      title: 'متجر أطلس',
      subtitle: 'متجر',
      statusLabel: 'تجريبي',
      client: 'شركة أطلس',
      summary: record.summary.ar,
      highlights: ['سريع'],
      layers: [{ id: 'system', label: 'النظام', caption: 'نظام هادئ.' }],
      link: { label: 'زيارة الموقع', href: 'https://atlas-store.example/' },
    });
    expect(en.screens?.desktop.light).toEqual({
      src: SCREENS.desktop.light,
      alt: 'Atlas Store — Desktop (Light mode)',
    });
    expect(en.screens?.desktop.dark.alt).toBe('Atlas Store — Desktop (Dark mode)');
    expect(en.screens?.mobile.light.alt).toBe('Atlas Store — Mobile (Light mode)');
    expect(en.screens?.mobile.dark.alt).toBe('Atlas Store — Mobile (Dark mode)');
    expect(en.screens?.desktop.light).not.toHaveProperty('width');
    expect(en.screens?.desktop.light).not.toHaveProperty('height');
    expect(ar.screens?.desktop.light.alt).toBe('متجر أطلس — سطح المكتب (الوضع الفاتح)');
    expect(ar.screens?.desktop.dark.alt).toBe('متجر أطلس — سطح المكتب (الوضع الغامق)');
    expect(ar.screens?.mobile.light.alt).toBe('متجر أطلس — الهاتف (الوضع الفاتح)');
    expect(ar.screens?.mobile.dark.alt).toBe('متجر أطلس — الهاتف (الوضع الغامق)');
  });

  it('falls back to work.statusLabels when a project has no status override', () => {
    const record = project({ id: 'quiet', status: 'concept' });
    const en = buildProjectContent(record, enWork, 'en');
    const ar = buildProjectContent(record, arWork, 'ar');
    expect(en.statusLabel).toBe(enWork.statusLabels.concept);
    expect(ar.statusLabel).toBe(arWork.statusLabels.concept);
    expect(ar.statusLabel).toMatch(ARABIC);
    for (const key of ['subtitle', 'client', 'link', 'highlights', 'stack', 'layers', 'screens']) {
      expect(en).not.toHaveProperty(key);
    }
    expect(en.title).toBe('Atlas Store');
    expect(en.summary).toBe(record.summary.en);
  });

  it('pins the flagship first and keeps editor order for the rest', () => {
    const flagship = project({
      id: FLAGSHIP_PROJECT_ID,
      title: { en: 'YSA STUDIO Platform', ar: 'منصّة YSA STUDIO' },
      layers: [LAYER],
    });
    const first = project({ id: 'first-project' });
    const second = project({ id: 'second-project' });
    const assembled = assembleProjects([first, flagship, second], enWork, 'en');
    expect(assembled.map((entry) => entry.id)).toEqual([
      FLAGSHIP_PROJECT_ID,
      'first-project',
      'second-project',
    ]);

    const withoutFlagship = assembleProjects([second, first], enWork, 'en');
    expect(withoutFlagship.map((entry) => entry.id)).toEqual(['second-project', 'first-project']);
    expect(assembleProjects([], enWork, 'en')).toEqual([]);
  });
});

describe('getProjects', () => {
  it('keeps the flagship platform pinned first in both locales', () => {
    for (const locale of ['en', 'ar'] as const) {
      const projects = getProjects(locale);
      const [flagship] = projects;
      expect(flagship?.id).toBe('ysa-studio-platform');
      expect(flagship?.status).toBe('live');
      expect(flagship?.year).toBe('2026');
      expect(flagship?.layers?.map((layer) => layer.id)).toEqual([
        'system',
        'motion',
        'bilingual',
        'performance',
      ]);
      expect(flagship?.screens).toBeUndefined();
      expect(projects.length).toBeGreaterThanOrEqual(1);
      expect(new Set(projects.map((entry) => entry.id)).size).toBe(projects.length);
    }
    expect(getProjects('en').map((entry) => entry.id)).toEqual(
      getProjects('ar').map((entry) => entry.id),
    );
  });

  it('defines localized labels for every status and screenshot/website control', () => {
    for (const locale of ['en', 'ar'] as const) {
      const work = getContent(locale).work;
      for (const status of PROJECT_STATUSES) {
        expect(work.statusLabels[status].trim().length).toBeGreaterThan(0);
      }
      for (const label of [
        work.labels.forWhom,
        work.labels.desktopView,
        work.labels.mobileView,
        work.labels.lightMode,
        work.labels.darkMode,
        work.labels.visitSite,
        work.labels.newTab,
      ]) {
        expect(label.trim().length).toBeGreaterThan(0);
      }
    }
    expect(CONTENT.ar.work.labels.forWhom).toMatch(ARABIC);
    expect(CONTENT.ar.work.labels.desktopView).toMatch(ARABIC);
    expect(CONTENT.ar.work.labels.mobileView).toMatch(ARABIC);
    expect(CONTENT.ar.work.labels.lightMode).toMatch(ARABIC);
    expect(CONTENT.ar.work.labels.darkMode).toMatch(ARABIC);
    expect(CONTENT.ar.work.labels.visitSite).toMatch(ARABIC);
    expect(CONTENT.ar.work.labels.newTab).toMatch(ARABIC);
    expect(CONTENT.ar.work.statusLabels.live).toMatch(ARABIC);
  });
});
