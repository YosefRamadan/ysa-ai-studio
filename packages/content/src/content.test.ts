import { describe, expect, it } from 'vitest';
import legalData from '../data/legal.json';
import projectsData from '../data/projects.json';
import siteData from '../data/site.json';
import {
  CONTENT,
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_META,
  SITE_CONFIG,
  SOCIAL_PLATFORMS,
  buildMailto,
  getContent,
  getProjects,
  localeHashHref,
  otherLocale,
} from './index';
import type { Locale } from './index';
import { parseLegalPages, parseSiteContent, parseSiteCopy } from './site';

const ARABIC = /[\u0600-\u06FF]/;

function collectStrings(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => collectStrings(entry, `${path}[${index}]`));
  }
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, entry]) =>
      collectStrings(entry, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shape);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, shape(entry)]),
    );
  }
  return typeof value;
}

describe('locale metadata', () => {
  it('defines English as the default LTR locale and Arabic as RTL', () => {
    expect(DEFAULT_LOCALE).toBe('en');
    expect(LOCALES).toEqual(['en', 'ar']);
    expect(LOCALE_META.en).toMatchObject({ htmlLang: 'en', dir: 'ltr', route: '/' });
    expect(LOCALE_META.ar).toMatchObject({ htmlLang: 'ar', dir: 'rtl', route: '/ar/' });
    expect(otherLocale('en')).toBe('ar');
    expect(otherLocale('ar')).toBe('en');
  });
});

describe('editable data files', () => {
  it('stores site and legal copy root-localized as { en, ar } for Pages CMS', () => {
    expect(Object.keys(siteData).sort()).toEqual(['ar', 'en']);
    expect(Object.keys(legalData).sort()).toEqual(['ar', 'en']);
    for (const locale of LOCALES) {
      const site = (siteData as Record<string, Record<string, unknown>>)[locale];
      expect(Object.keys(site ?? {}).sort()).toEqual([
        'boot',
        'contact',
        'footer',
        'hero',
        'meta',
        'nav',
        'notFound',
        'studio',
        'work',
      ]);
      expect(site?.work).not.toHaveProperty('projects');
      const legal = (legalData as Record<string, Record<string, unknown>>)[locale];
      expect(Object.keys(legal ?? {}).sort()).toEqual(['privacy', 'terms']);
    }
  });

  it('keeps projects.json at version 4 with a single unified project list', () => {
    expect(projectsData.version).toBe(4);
    expect(Object.keys(projectsData).sort()).toEqual(['projects', 'version']);
    expect(Array.isArray(projectsData.projects)).toBe(true);
    const flagship = projectsData.projects.find((project) => project.id === 'ysa-studio-platform');
    expect(flagship).toBeDefined();
    expect(flagship?.status).toBe('live');
    expect(flagship?.year).toBe('2026');
    expect(flagship).not.toHaveProperty('desktop');
    expect(flagship).not.toHaveProperty('mobile');
  });
});

describe.each(LOCALES)('content: %s', (locale) => {
  const content = getContent(locale);

  it('contains no lorem ipsum, placeholder markers or empty strings', () => {
    const forbidden = /lorem ipsum|dolor sit amet|TODO|TBD|xxx|placeholder/i;
    const strings = collectStrings(content);
    expect(strings.length).toBeGreaterThan(80);
    for (const [path, value] of strings) {
      expect(value.trim().length, `${path} is empty`).toBeGreaterThan(0);
      expect(value, `${path} contains forbidden filler`).not.toMatch(forbidden);
    }
  });

  it('has unique section anchors and ids used by the navigation', () => {
    const ids = content.nav.sections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['studio', 'work', 'contact']));
  });

  it('keeps invented claims and fake metrics out of the copy', () => {
    const allText = collectStrings(content)
      .map(([, value]) => value)
      .join(' ');
    expect(allText).not.toMatch(/\b\d+\s*%\s*(?:faster|more|increase)/i);
    expect(allText).not.toMatch(/\b\d+\+?\s+years/i);
    expect(allText).not.toMatch(/\b\d+\+?\s+(?:clients|projects|brands|customers)\b/i);
    expect(allText).not.toMatch(/testimonial/i);
  });

  it('links contact and hero CTAs to sections that exist', () => {
    for (const link of [
      content.hero.primaryCta,
      content.hero.secondaryCta,
      content.work.openSlot.cta,
    ]) {
      expect(link.href.startsWith('#')).toBe(true);
      const target = link.href.slice(1);
      expect(['studio', 'work', 'contact']).toContain(target);
    }
    expect(content.nav.sections.map((section) => `#${section.id}`)).toEqual(
      expect.arrayContaining([content.hero.primaryCta.href, content.hero.secondaryCta.href]),
    );
  });

  it('keeps non-empty studio principles, capabilities and contact/footer social labels', () => {
    expect(content.studio.principles.length).toBeGreaterThan(0);
    expect(content.studio.capabilities.length).toBeGreaterThan(0);
    expect(content.hero.capabilities.length).toBeGreaterThan(0);
    expect(content.contact.socialLabel.trim().length).toBeGreaterThan(0);
    expect(content.footer.socialLabel.trim().length).toBeGreaterThan(0);
    expect(content.footer.legalLabel.trim().length).toBeGreaterThan(0);
    expect(content.footer.privacy.trim().length).toBeGreaterThan(0);
    expect(content.footer.terms.trim().length).toBeGreaterThan(0);
  });

  it('exposes structured privacy and terms pages without hard-coded contact addresses', () => {
    for (const page of [content.legal.privacy, content.legal.terms]) {
      expect(page.metaTitle.trim().length).toBeGreaterThan(0);
      expect(page.eyebrow.trim().length).toBeGreaterThan(0);
      expect(page.title.trim().length).toBeGreaterThan(0);
      expect(page.lead.trim().length).toBeGreaterThan(0);
      expect(page.lastUpdatedLabel.trim().length).toBeGreaterThan(0);
      expect(page.lastUpdated.trim().length).toBeGreaterThan(0);
      expect(page.sections.length).toBeGreaterThanOrEqual(3);
      for (const section of page.sections) {
        expect(section.heading.trim().length).toBeGreaterThan(0);
        expect(section.paragraphs.length).toBeGreaterThan(0);
        for (const paragraph of section.paragraphs) {
          expect(paragraph.trim().length).toBeGreaterThan(20);
        }
      }
      expect(page.contactTitle.trim().length).toBeGreaterThan(0);
      expect(page.contactText.trim().length).toBeGreaterThan(0);
      expect(page.contactCta.trim().length).toBeGreaterThan(0);
      expect(page.backHome.trim().length).toBeGreaterThan(0);
      const legalText = collectStrings(page)
        .map(([, value]) => value)
        .join(' ');
      // The contact button builds its mailto from SITE_CONFIG.contactEmail.
      expect(legalText).not.toContain('@');
    }
    const legalText = collectStrings(content.legal)
      .map(([, value]) => value)
      .join(' ');
    expect(legalText).toMatch(/GitHub Pages/);
    expect(legalText).not.toMatch(/LLC|Ltd\.|Inc\.|registered office|street address/i);
  });

  it('keeps the not-found page linking to the other locale', () => {
    expect(content.notFound.switchLocaleHref).toBe(locale === 'en' ? '/ar/' : '/');
    expect(content.work).not.toHaveProperty('projects');
  });
});

describe('bilingual parity', () => {
  it('has identical structure for English and Arabic', () => {
    expect(shape(CONTENT.ar)).toEqual(shape(CONTENT.en));
  });

  it('keeps hrefs, anchors and project ids identical across locales', () => {
    const en = CONTENT.en;
    const ar = CONTENT.ar;
    expect(ar.nav.sections.map((section) => section.id)).toEqual(
      en.nav.sections.map((section) => section.id),
    );
    expect(ar.hero.primaryCta.href).toBe(en.hero.primaryCta.href);
    expect(ar.hero.secondaryCta.href).toBe(en.hero.secondaryCta.href);
    expect(ar.work.openSlot.cta.href).toBe(en.work.openSlot.cta.href);
    expect(en.notFound.switchLocaleHref).toBe('/ar/');
    expect(ar.notFound.switchLocaleHref).toBe('/');
    expect(getProjects('ar').map((project) => project.id)).toEqual(
      getProjects('en').map((project) => project.id),
    );
    expect(shape(getProjects('ar'))).toEqual(shape(getProjects('en')));
  });

  it('writes distinct copy per locale (no untranslated body text)', () => {
    const en = CONTENT.en;
    const ar = CONTENT.ar;
    expect(ar.hero.titleAccent).not.toBe(en.hero.titleAccent);
    expect(ar.hero.description).not.toBe(en.hero.description);
    expect(ar.studio.lead).not.toBe(en.studio.lead);
    expect(ar.work.title).not.toBe(en.work.title);
    expect(ar.contact.title).not.toBe(en.contact.title);
    expect(ar.legal.privacy.title).not.toBe(en.legal.privacy.title);
    expect(ar.legal.terms.title).not.toBe(en.legal.terms.title);
    expect(ar.legal.privacy.lead).not.toBe(en.legal.privacy.lead);
    expect(ar.studio.principles.map((p) => p.title)).not.toEqual(
      en.studio.principles.map((p) => p.title),
    );
  });

  it('uses Arabic script for Arabic headlines, legal pages and project layers', () => {
    expect(CONTENT.ar.hero.titleLead).toMatch(ARABIC);
    expect(CONTENT.ar.hero.titleAccent).toMatch(ARABIC);
    expect(CONTENT.ar.studio.title).toMatch(ARABIC);
    expect(CONTENT.ar.contact.title).toMatch(ARABIC);
    expect(CONTENT.ar.legal.privacy.title).toMatch(ARABIC);
    expect(CONTENT.ar.legal.terms.title).toMatch(ARABIC);
    for (const page of [CONTENT.ar.legal.privacy, CONTENT.ar.legal.terms]) {
      for (const section of page.sections) {
        expect(section.heading).toMatch(ARABIC);
        expect(section.paragraphs.join(' ')).toMatch(ARABIC);
      }
    }
    const [flagship] = getProjects('ar');
    expect(flagship?.title).toMatch(ARABIC);
    expect(flagship?.summary).toMatch(ARABIC);
    for (const layer of flagship?.layers ?? []) {
      expect(layer.label).toMatch(ARABIC);
      expect(layer.caption).toMatch(ARABIC);
    }
  });
});

describe('flagship project', () => {
  it.each(LOCALES)('stays pinned first with its layers and valid optional media (%s)', (locale) => {
    const projects = getProjects(locale);
    const [flagship] = projects;
    expect(flagship?.id).toBe('ysa-studio-platform');
    expect(flagship?.status).toBe('live');
    expect(flagship?.year).toBe('2026');
    expect(flagship?.statusLabel.trim().length).toBeGreaterThan(0);
    expect(flagship?.highlights?.length ?? 0).toBeGreaterThan(0);
    expect(flagship?.stack?.length ?? 0).toBeGreaterThan(0);
    expect(flagship?.layers?.map((layer) => layer.id)).toEqual([
      'system',
      'motion',
      'bilingual',
      'performance',
    ]);
    for (const layer of flagship?.layers ?? []) {
      expect(layer.label.trim().length).toBeGreaterThan(0);
      expect(layer.caption.trim().length).toBeGreaterThan(0);
    }
    // The launch data ships no flagship screenshots or website link; if the
    // owner adds real ones through Pages CMS, only a complete four-image set and
    // an http(s) URL (both enforced by the parser) may appear here.
    if (flagship?.screens) {
      for (const shot of [
        flagship.screens.desktop.light,
        flagship.screens.desktop.dark,
        flagship.screens.mobile.light,
        flagship.screens.mobile.dark,
      ]) {
        expect(shot.src).toMatch(/^\/work\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:webp|png|jpe?g)$/);
        expect(shot.alt.trim().length).toBeGreaterThan(0);
      }
    }
    if (flagship?.link) {
      expect(flagship.link.href).toMatch(/^https?:\/\//);
      expect(flagship.link.label.trim().length).toBeGreaterThan(0);
    }
    expect(new Set(projects.map((project) => project.id)).size).toBe(projects.length);
  });

  it('keeps layer ids aligned across locales while translating their copy', () => {
    const [en] = getProjects('en');
    const [ar] = getProjects('ar');
    expect(ar?.layers?.map((layer) => layer.id)).toEqual(en?.layers?.map((layer) => layer.id));
    expect(ar?.layers?.map((layer) => layer.label)).not.toEqual(
      en?.layers?.map((layer) => layer.label),
    );
    expect(ar?.layers?.map((layer) => layer.caption)).not.toEqual(
      en?.layers?.map((layer) => layer.caption),
    );
    expect(ar?.title).not.toBe(en?.title);
    expect(ar?.summary).not.toBe(en?.summary);
  });
});

describe('site config and helpers', () => {
  it('uses the real launch domain, email and social profiles', () => {
    expect(SITE_CONFIG.name).toBe('YSA STUDIO');
    expect(SITE_CONFIG.shortName).toBe('YSA');
    expect(SITE_CONFIG.siteUrl).toBe('https://ysa.ai.studio');
    expect(SITE_CONFIG.contactEmail).toBe('studioysa9@gmail.com');
    expect(SITE_CONFIG.socials).toEqual([
      {
        platform: 'linkedin',
        label: 'LinkedIn',
        href: 'https://www.linkedin.com/in/yosef-ramadan-241264453/',
      },
      { platform: 'github', label: 'GitHub', href: 'https://github.com/YosefRamadan/' },
    ]);
    const serialized = JSON.stringify(SITE_CONFIG);
    expect(serialized).not.toMatch(/\.example|placeholder|hello@/i);
    expect(Object.isFrozen(SITE_CONFIG)).toBe(true);
    expect(Object.isFrozen(SITE_CONFIG.socials)).toBe(true);
    expect(Object.isFrozen(SITE_CONFIG.socials[0])).toBe(true);
  });

  it('recognizes every social platform and validates links in settings', () => {
    expect([...SOCIAL_PLATFORMS]).toEqual([
      'linkedin',
      'github',
      'x',
      'instagram',
      'youtube',
      'website',
    ]);
    for (const social of SITE_CONFIG.socials) {
      expect(SOCIAL_PLATFORMS).toContain(social.platform);
      expect(social.label.trim().length).toBeGreaterThan(0);
      expect(social.href.startsWith('https://')).toBe(true);
    }
  });

  it('builds encoded mailto links with the studio address', () => {
    const href = buildMailto(SITE_CONFIG.contactEmail, 'Project — test', 'Line 1\nLine 2');
    expect(href.startsWith(`mailto:${SITE_CONFIG.contactEmail}?subject=`)).toBe(true);
    expect(href).toContain(encodeURIComponent('Project — test'));
    expect(href).toContain(encodeURIComponent('Line 1\nLine 2'));
  });

  it('resolves locale-aware hash links', () => {
    expect(localeHashHref('en', '#work')).toBe('/#work');
    expect(localeHashHref('ar', 'work')).toBe('/ar/#work');
    const locales: Locale[] = ['en', 'ar'];
    expect(locales.map(getContent)).toHaveLength(2);
  });
});

describe('content parsers', () => {
  it('returns deeply frozen content', () => {
    expect(Object.isFrozen(CONTENT)).toBe(true);
    expect(Object.isFrozen(CONTENT.en)).toBe(true);
    expect(Object.isFrozen(CONTENT.en.hero)).toBe(true);
    expect(Object.isFrozen(CONTENT.en.studio.principles)).toBe(true);
    expect(Object.isFrozen(CONTENT.en.legal.privacy.sections[0]?.paragraphs)).toBe(true);
  });

  it('fails loudly with the exact path when a copy field is missing or blank', () => {
    const broken = structuredClone(siteData) as Record<string, any>;
    broken.en.hero.titleLead = '   ';
    expect(() => parseSiteCopy(broken)).toThrow(/site\.en\.hero\.titleLead/);

    const missing = structuredClone(siteData) as Record<string, any>;
    delete missing.ar.nav.theme.toDark;
    expect(() => parseSiteCopy(missing)).toThrow(/site\.ar\.nav\.theme\.toDark/);

    const duplicate = structuredClone(siteData) as Record<string, any>;
    duplicate.en.nav.sections[1].id = 'studio';
    expect(() => parseSiteCopy(duplicate)).toThrow(/site\.en\.nav\.sections/);

    const wrongList = structuredClone(siteData) as Record<string, any>;
    wrongList.en.hero.capabilities = [];
    expect(() => parseSiteCopy(wrongList)).toThrow(/site\.en\.hero\.capabilities/);
  });

  it('validates legal pages strictly', () => {
    const broken = structuredClone(legalData) as Record<string, any>;
    broken.en.privacy.sections = [];
    expect(() => parseLegalPages(broken)).toThrow(/legal\.en\.privacy\.sections/);

    const blankParagraph = structuredClone(legalData) as Record<string, any>;
    blankParagraph.ar.terms.sections[0].paragraphs[0] = ' ';
    expect(() => parseLegalPages(blankParagraph)).toThrow(
      /legal\.ar\.terms\.sections\[0\]\.paragraphs\[0\]/,
    );

    const missingTerms = structuredClone(legalData) as Record<string, any>;
    delete missingTerms.ar.terms;
    expect(() => parseLegalPages(missingTerms)).toThrow(/legal\.ar\.terms/);
  });

  it('merges site copy and legal pages into one frozen content map', () => {
    const content = parseSiteContent(siteData, legalData);
    expect(content.en.legal.privacy.title).toBe('Privacy policy');
    expect(content.ar.legal.terms.title).toBe('شروط الاستخدام');
    expect(Object.isFrozen(content.ar.legal.terms)).toBe(true);
    expect(() => parseSiteContent(structuredClone(siteData), { en: {}, ar: {} })).toThrow(
      /legal\.en\.privacy/,
    );
  });
});
