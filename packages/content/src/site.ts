import type {
  BootContent,
  ContactContent,
  FooterContent,
  HeroContent,
  LegalContent,
  LegalPageContent,
  LinkContent,
  Locale,
  MetaContent,
  NavContent,
  NotFoundContent,
  OpenSlotContent,
  PrincipleContent,
  SectionLink,
  SiteContent,
  StudioContent,
  WorkContent,
} from './types';

/**
 * Pure parsers for the editable copy files (`data/site.json` and
 * `data/legal.json`). Pages CMS writes these files as root-localized objects
 * (`{ en, ar }`); the parsers validate every field and throw an actionable
 * error so a missing translation or malformed save never ships silently.
 */

type Dict = Record<string, unknown>;

const SECTION_ANCHORS = ['studio', 'work', 'contact'] as const;
const PROJECT_STATUS_KEYS = ['live', 'in-progress', 'concept', 'archived'] as const;

export type SiteCopyContent = Omit<SiteContent, 'legal'>;

function fail(path: string, message: string): never {
  throw new Error(`Invalid site content at ${path}: ${message}`);
}

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function obj(value: unknown, path: string): Dict {
  if (!isRecord(value)) fail(path, 'must be an object');
  return value;
}

function str(
  value: unknown,
  path: string,
  options: { multiline?: boolean; max?: number } = {},
): string {
  if (typeof value !== 'string') fail(path, 'must be a string');
  let text = value.replace(/\u0000/g, '').trim();
  text = options.multiline ? text.replace(/\r\n?/g, '\n') : text.replace(/\s+/g, ' ');
  if (text.length === 0) fail(path, 'must not be empty');
  if (options.max !== undefined && [...text].length > options.max) {
    fail(path, `must be at most ${options.max} characters`);
  }
  return text;
}

function list<T>(
  value: unknown,
  path: string,
  parseItem: (entry: unknown, itemPath: string) => T,
  options: { min?: number; max?: number } = {},
): T[] {
  if (!Array.isArray(value)) fail(path, 'must be a list');
  if (options.min !== undefined && value.length < options.min) {
    fail(path, `must contain at least ${options.min} item(s)`);
  }
  if (options.max !== undefined && value.length > options.max) {
    fail(path, `must contain at most ${options.max} item(s)`);
  }
  return value.map((entry, index) => parseItem(entry, `${path}[${index}]`));
}

function strList(
  value: unknown,
  path: string,
  options: { min?: number; multiline?: boolean } = {},
): string[] {
  return list(
    value,
    path,
    (entry, itemPath) => str(entry, itemPath, { multiline: options.multiline }),
    { min: options.min },
  );
}

function link(value: unknown, path: string): LinkContent {
  const raw = obj(value, path);
  return { label: str(raw.label, `${path}.label`), href: str(raw.href, `${path}.href`) };
}

function localeEntry(raw: unknown, locale: Locale, root: string): Dict {
  const rootObj = obj(raw, root);
  return obj(rootObj[locale], `${root}.${locale}`);
}

function parseMeta(raw: unknown, path: string): MetaContent {
  const r = obj(raw, path);
  return {
    title: str(r.title, `${path}.title`),
    description: str(r.description, `${path}.description`),
    ogLocale: str(r.ogLocale, `${path}.ogLocale`),
  };
}

function parseNav(raw: unknown, path: string): NavContent {
  const r = obj(raw, path);
  const sections = list(
    r.sections,
    `${path}.sections`,
    (entry, itemPath): SectionLink => {
      const section = obj(entry, itemPath);
      const id = str(section.id, `${itemPath}.id`);
      if (!(SECTION_ANCHORS as readonly string[]).includes(id)) {
        fail(`${itemPath}.id`, `must be one of: ${SECTION_ANCHORS.join(', ')}`);
      }
      return { id: id as SectionLink['id'], label: str(section.label, `${itemPath}.label`) };
    },
    { min: 1 },
  );
  const ids = sections.map((section) => section.id);
  if (new Set(ids).size !== ids.length) fail(`${path}.sections`, 'must not repeat a section id');
  const menu = obj(r.menu, `${path}.menu`);
  const theme = obj(r.theme, `${path}.theme`);
  const language = obj(r.language, `${path}.language`);
  return {
    skipToContent: str(r.skipToContent, `${path}.skipToContent`),
    homeLabel: str(r.homeLabel, `${path}.homeLabel`),
    sections,
    menu: {
      open: str(menu.open, `${path}.menu.open`),
      close: str(menu.close, `${path}.menu.close`),
      label: str(menu.label, `${path}.menu.label`),
      drawerTitle: str(menu.drawerTitle, `${path}.menu.drawerTitle`),
    },
    progressLabel: str(r.progressLabel, `${path}.progressLabel`),
    theme: {
      groupLabel: str(theme.groupLabel, `${path}.theme.groupLabel`),
      toLight: str(theme.toLight, `${path}.theme.toLight`),
      toDark: str(theme.toDark, `${path}.theme.toDark`),
    },
    language: {
      switchTo: str(language.switchTo, `${path}.language.switchTo`),
      switchLabel: str(language.switchLabel, `${path}.language.switchLabel`),
      currentLabel: str(language.currentLabel, `${path}.language.currentLabel`),
    },
  };
}

function parseBoot(raw: unknown, path: string): BootContent {
  const r = obj(raw, path);
  return {
    label: str(r.label, `${path}.label`),
    caption: str(r.caption, `${path}.caption`),
    errorTitle: str(r.errorTitle, `${path}.errorTitle`),
    continueLabel: str(r.continueLabel, `${path}.continueLabel`),
    diagnosticsLabel: str(r.diagnosticsLabel, `${path}.diagnosticsLabel`),
  };
}

function parseHero(raw: unknown, path: string): HeroContent {
  const r = obj(raw, path);
  return {
    eyebrow: str(r.eyebrow, `${path}.eyebrow`),
    titleLead: str(r.titleLead, `${path}.titleLead`),
    titleAccent: str(r.titleAccent, `${path}.titleAccent`),
    description: str(r.description, `${path}.description`),
    primaryCta: link(r.primaryCta, `${path}.primaryCta`),
    secondaryCta: link(r.secondaryCta, `${path}.secondaryCta`),
    scrollCue: str(r.scrollCue, `${path}.scrollCue`),
    capabilitiesLabel: str(r.capabilitiesLabel, `${path}.capabilitiesLabel`),
    capabilities: strList(r.capabilities, `${path}.capabilities`, { min: 1 }),
  };
}

function parseStudio(raw: unknown, path: string): StudioContent {
  const r = obj(raw, path);
  const principles = list(
    r.principles,
    `${path}.principles`,
    (entry, itemPath): PrincipleContent => {
      const principle = obj(entry, itemPath);
      return {
        title: str(principle.title, `${itemPath}.title`),
        description: str(principle.description, `${itemPath}.description`),
      };
    },
    { min: 1 },
  );
  return {
    eyebrow: str(r.eyebrow, `${path}.eyebrow`),
    title: str(r.title, `${path}.title`),
    lead: str(r.lead, `${path}.lead`),
    paragraphs: strList(r.paragraphs, `${path}.paragraphs`, { min: 1 }),
    principles,
    capabilitiesTitle: str(r.capabilitiesTitle, `${path}.capabilitiesTitle`),
    capabilities: strList(r.capabilities, `${path}.capabilities`, { min: 1 }),
    platformLabel: str(r.platformLabel, `${path}.platformLabel`),
    platformNote: str(r.platformNote, `${path}.platformNote`),
  };
}

function parseWork(raw: unknown, path: string): WorkContent {
  const r = obj(raw, path);
  const openSlotRaw = obj(r.openSlot, `${path}.openSlot`);
  const openSlot: OpenSlotContent = {
    eyebrow: str(openSlotRaw.eyebrow, `${path}.openSlot.eyebrow`),
    title: str(openSlotRaw.title, `${path}.openSlot.title`),
    description: str(openSlotRaw.description, `${path}.openSlot.description`),
    cta: link(openSlotRaw.cta, `${path}.openSlot.cta`),
  };
  const statusRaw = obj(r.statusLabels, `${path}.statusLabels`);
  const statusLabels = Object.fromEntries(
    PROJECT_STATUS_KEYS.map((status) => [
      status,
      str(statusRaw[status], `${path}.statusLabels.${status}`),
    ]),
  ) as Record<(typeof PROJECT_STATUS_KEYS)[number], string>;
  const labelsRaw = obj(r.labels, `${path}.labels`);
  const labelKeys = [
    'flagship',
    'year',
    'status',
    'highlights',
    'stack',
    'visual',
    'visualLabel',
    'forWhom',
    'desktopView',
    'mobileView',
    'lightMode',
    'darkMode',
    'visitSite',
    'newTab',
  ] as const;
  const labels = Object.fromEntries(
    labelKeys.map((key) => [key, str(labelsRaw[key], `${path}.labels.${key}`)]),
  ) as Record<(typeof labelKeys)[number], string>;
  return {
    eyebrow: str(r.eyebrow, `${path}.eyebrow`),
    title: str(r.title, `${path}.title`),
    lead: str(r.lead, `${path}.lead`),
    openSlot,
    statusLabels,
    labels,
  };
}

function parseContact(raw: unknown, path: string): ContactContent {
  const r = obj(raw, path);
  return {
    eyebrow: str(r.eyebrow, `${path}.eyebrow`),
    title: str(r.title, `${path}.title`),
    lead: str(r.lead, `${path}.lead`),
    emailCta: str(r.emailCta, `${path}.emailCta`),
    copyEmail: str(r.copyEmail, `${path}.copyEmail`),
    copied: str(r.copied, `${path}.copied`),
    copyFailed: str(r.copyFailed, `${path}.copyFailed`),
    directLabel: str(r.directLabel, `${path}.directLabel`),
    socialLabel: str(r.socialLabel, `${path}.socialLabel`),
    note: str(r.note, `${path}.note`),
    emailSubject: str(r.emailSubject, `${path}.emailSubject`),
    emailBody: str(r.emailBody, `${path}.emailBody`, { multiline: true }),
  };
}

function parseFooter(raw: unknown, path: string): FooterContent {
  const r = obj(raw, path);
  return {
    tagline: str(r.tagline, `${path}.tagline`),
    note: str(r.note, `${path}.note`),
    navLabel: str(r.navLabel, `${path}.navLabel`),
    rights: str(r.rights, `${path}.rights`),
    backToTop: str(r.backToTop, `${path}.backToTop`),
    languageLabel: str(r.languageLabel, `${path}.languageLabel`),
    socialLabel: str(r.socialLabel, `${path}.socialLabel`),
    legalLabel: str(r.legalLabel, `${path}.legalLabel`),
    privacy: str(r.privacy, `${path}.privacy`),
    terms: str(r.terms, `${path}.terms`),
  };
}

function parseNotFound(raw: unknown, path: string): NotFoundContent {
  const r = obj(raw, path);
  return {
    metaTitle: str(r.metaTitle, `${path}.metaTitle`),
    eyebrow: str(r.eyebrow, `${path}.eyebrow`),
    title: str(r.title, `${path}.title`),
    description: str(r.description, `${path}.description`),
    homeCta: str(r.homeCta, `${path}.homeCta`),
    contactCta: str(r.contactCta, `${path}.contactCta`),
    switchLocaleLabel: str(r.switchLocaleLabel, `${path}.switchLocaleLabel`),
    switchLocaleHref: str(r.switchLocaleHref, `${path}.switchLocaleHref`),
  };
}

function parseSiteCopyForLocale(raw: unknown, path: string): SiteCopyContent {
  const r = obj(raw, path);
  return {
    meta: parseMeta(r.meta, `${path}.meta`),
    nav: parseNav(r.nav, `${path}.nav`),
    boot: parseBoot(r.boot, `${path}.boot`),
    hero: parseHero(r.hero, `${path}.hero`),
    studio: parseStudio(r.studio, `${path}.studio`),
    work: parseWork(r.work, `${path}.work`),
    contact: parseContact(r.contact, `${path}.contact`),
    footer: parseFooter(r.footer, `${path}.footer`),
    notFound: parseNotFound(r.notFound, `${path}.notFound`),
  };
}

function parseLegalPage(raw: unknown, path: string): LegalPageContent {
  const r = obj(raw, path);
  const sections = list(
    r.sections,
    `${path}.sections`,
    (entry, itemPath) => {
      const section = obj(entry, itemPath);
      return {
        heading: str(section.heading, `${itemPath}.heading`),
        paragraphs: strList(section.paragraphs, `${itemPath}.paragraphs`, {
          min: 1,
          multiline: true,
        }),
      };
    },
    { min: 1 },
  );
  return {
    metaTitle: str(r.metaTitle, `${path}.metaTitle`),
    eyebrow: str(r.eyebrow, `${path}.eyebrow`),
    title: str(r.title, `${path}.title`),
    lead: str(r.lead, `${path}.lead`),
    lastUpdatedLabel: str(r.lastUpdatedLabel, `${path}.lastUpdatedLabel`),
    lastUpdated: str(r.lastUpdated, `${path}.lastUpdated`),
    sections,
    contactTitle: str(r.contactTitle, `${path}.contactTitle`),
    contactText: str(r.contactText, `${path}.contactText`),
    contactCta: str(r.contactCta, `${path}.contactCta`),
    backHome: str(r.backHome, `${path}.backHome`),
  };
}

function parseLegalForLocale(raw: unknown, path: string): LegalContent {
  const r = obj(raw, path);
  return {
    privacy: parseLegalPage(r.privacy, `${path}.privacy`),
    terms: parseLegalPage(r.terms, `${path}.terms`),
  };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const entry of Object.values(value as Record<string, unknown>)) deepFreeze(entry);
    Object.freeze(value);
  }
  return value;
}

/** Validates and returns `{ en, ar }` site copy (without legal pages). */
export function parseSiteCopy(raw: unknown): Readonly<Record<Locale, SiteCopyContent>> {
  const en = parseSiteCopyForLocale(localeEntry(raw, 'en', 'site'), 'site.en');
  const ar = parseSiteCopyForLocale(localeEntry(raw, 'ar', 'site'), 'site.ar');
  return { en, ar };
}

/** Validates and returns `{ en, ar }` legal pages from `data/legal.json`. */
export function parseLegalPages(raw: unknown): Readonly<Record<Locale, LegalContent>> {
  const en = parseLegalForLocale(localeEntry(raw, 'en', 'legal'), 'legal.en');
  const ar = parseLegalForLocale(localeEntry(raw, 'ar', 'legal'), 'legal.ar');
  return { en, ar };
}

/**
 * Builds the frozen, validated `CONTENT` map used by the public site: site copy
 * from `data/site.json` merged with legal pages from `data/legal.json`.
 */
export function parseSiteContent(
  siteRaw: unknown,
  legalRaw: unknown,
): Readonly<Record<Locale, SiteContent>> {
  const copy = parseSiteCopy(siteRaw);
  const legal = parseLegalPages(legalRaw);
  return deepFreeze({
    en: { ...copy.en, legal: legal.en },
    ar: { ...copy.ar, legal: legal.ar },
  });
}
