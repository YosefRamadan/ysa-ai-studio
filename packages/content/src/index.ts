import legalData from '../data/legal.json';
import projectsData from '../data/projects.json';
import siteData from '../data/site.json';
import { assembleProjects, parseProjectsFile } from './projects';
import { parseSiteContent } from './site';
import type { Locale, LocaleMeta, ProjectContent, SiteContent } from './types';

export const LOCALES = ['en', 'ar'] as const;
export const DEFAULT_LOCALE: Locale = 'en';

export const LOCALE_META: Readonly<Record<Locale, LocaleMeta>> = Object.freeze({
  en: Object.freeze({
    code: 'en',
    htmlLang: 'en',
    dir: 'ltr',
    route: '/',
    label: 'English',
  }),
  ar: Object.freeze({
    code: 'ar',
    htmlLang: 'ar',
    dir: 'rtl',
    route: '/ar/',
    label: 'العربية',
  }),
});

/** Validated, frozen bilingual copy from `data/site.json` + `data/legal.json`. */
export const CONTENT: Readonly<Record<Locale, SiteContent>> = parseSiteContent(siteData, legalData);

export function getContent(locale: Locale): SiteContent {
  return CONTENT[locale];
}

/** Validated project records from `data/projects.json` (version 4). */
const PROJECT_RECORDS = parseProjectsFile(projectsData);

/**
 * Every project shown in the Work section for a locale. The flagship stays
 * pinned first; the remaining projects follow the order in `projects.json`.
 */
export function getProjects(locale: Locale): ProjectContent[] {
  const content = CONTENT[locale];
  return assembleProjects(PROJECT_RECORDS, content.work, locale);
}

export function getLocaleMeta(locale: Locale): LocaleMeta {
  return LOCALE_META[locale];
}

export function otherLocale(locale: Locale): Locale {
  return locale === 'en' ? 'ar' : 'en';
}

/** Builds a mailto: URL with an encoded subject and body for the contact CTA. */
export function buildMailto(email: string, subject: string, body: string): string {
  const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return `mailto:${email}?${query}`;
}

/** Resolves a section hash (e.g. '#work') for the given locale's page. */
export function localeHashHref(locale: Locale, hash: string): string {
  const normalized = hash.startsWith('#') ? hash : `#${hash}`;
  return `${LOCALE_META[locale].route}${normalized}`;
}

export { SITE_CONFIG, SECTION_IDS } from './config';
export {
  normalizeContactEmail,
  normalizeSiteUrl,
  normalizeSocialHref,
  parseSiteSettings,
} from './settings';
export * from './projects';
export type {
  BootContent,
  ContactContent,
  Direction,
  FooterContent,
  HeroContent,
  LegalContent,
  LegalPageContent,
  LegalPageId,
  LegalSectionContent,
  LinkContent,
  Locale,
  LocaleMeta,
  MetaContent,
  NavContent,
  NotFoundContent,
  OpenSlotContent,
  PrincipleContent,
  ProjectContent,
  ProjectLayerContent,
  ProjectLayerId,
  ProjectScreenshot,
  ProjectScreenshotPair,
  ProjectScreens,
  ProjectStatus,
  SectionLink,
  SiteContent,
  SiteSettings,
  SocialLink,
  SocialPlatform,
  StudioContent,
  WorkContent,
} from './types';
export { SOCIAL_PLATFORMS } from './types';
