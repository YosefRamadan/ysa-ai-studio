import {
  SITE_CONFIG,
  buildMailto,
  getContent,
  normalizeContactEmail,
  normalizeSiteUrl,
} from '@ysa/content';
import type { LegalPageId, Locale } from '@ysa/content';

/**
 * Build-time site settings. Defaults come from `packages/content/data/settings.json`
 * (editable in Pages CMS); `PUBLIC_SITE_URL` and `PUBLIC_CONTACT_EMAIL` override
 * them for a build without touching content files. Invalid overrides fail loudly
 * instead of silently shipping a broken canonical URL or contact address.
 */
export function resolveSiteUrl(override: string | undefined, fallback: string): string {
  const value = override?.trim();
  if (!value) return fallback;
  const normalized = normalizeSiteUrl(value);
  if (!normalized) {
    throw new Error(
      `Invalid PUBLIC_SITE_URL "${value}". Use an absolute http(s) URL without credentials, query or hash.`,
    );
  }
  return normalized;
}

export function resolveContactEmail(override: string | undefined, fallback: string): string {
  const value = override?.trim();
  if (!value) return fallback;
  const normalized = normalizeContactEmail(value);
  if (!normalized) {
    throw new Error(`Invalid PUBLIC_CONTACT_EMAIL "${value}". Use a valid email address.`);
  }
  return normalized;
}

export const siteUrl = resolveSiteUrl(import.meta.env.PUBLIC_SITE_URL, SITE_CONFIG.siteUrl);
export const contactEmail = resolveContactEmail(
  import.meta.env.PUBLIC_CONTACT_EMAIL,
  SITE_CONFIG.contactEmail,
);

/** Absolute URL for a root-relative path, keeping any path prefix in `siteUrl`. */
export function absoluteUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${siteUrl}${normalized}`;
}

/** Absolute canonical URL for a route ('/' or '/ar/'). */
export function canonicalUrl(route: string): string {
  return absoluteUrl(route);
}

export const LEGAL_PAGE_IDS = ['privacy', 'terms'] as const satisfies readonly LegalPageId[];

/** Locale-aware path of a legal page ('/privacy/', '/ar/terms/', …). */
export function legalPath(locale: Locale, page: LegalPageId): string {
  return locale === 'en' ? `/${page}/` : `/ar/${page}/`;
}

/** mailto: link with a pre-filled, localized subject and short body. */
export function contactMailto(locale: Locale): string {
  const contact = getContent(locale).contact;
  return buildMailto(contactEmail, contact.emailSubject, contact.emailBody);
}
