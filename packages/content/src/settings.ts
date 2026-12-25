import { SOCIAL_PLATFORMS } from './types';
import type { SiteSettings, SocialLink, SocialPlatform } from './types';

/**
 * Pure parser for `packages/content/data/settings.json` (edited through Pages CMS).
 * Unlike the tolerant project parser, settings are launch-critical: an invalid
 * value returns `null` so `SITE_CONFIG` can fail loudly at build time.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FORBIDDEN_URL_CHARS = /[\s\u0000-\u001f\u007f]/u;

export const SETTINGS_LIMITS = Object.freeze({
  emailMax: 254,
  socialLabelMax: 60,
  socialHrefMax: 2048,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalizes the public site URL: absolute http/https only, no credentials,
 * query or hash, and no trailing slash (`https://ysa.ai.studio/` →
 * `https://ysa.ai.studio`). Returns null when invalid.
 */
export function normalizeSiteUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/\u0000/g, '').trim();
  if (trimmed.length === 0 || FORBIDDEN_URL_CHARS.test(trimmed)) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (!parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) {
    return null;
  }
  const path = parsed.pathname.replace(/\/+$/g, '');
  return `${parsed.origin}${path}`;
}

/** Trims an email address and checks its shape; returns null when invalid. */
export function normalizeContactEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/\u0000/g, '').trim();
  if (trimmed.length === 0 || [...trimmed].length > SETTINGS_LIMITS.emailMax) return null;
  if (FORBIDDEN_URL_CHARS.test(trimmed) || !EMAIL_PATTERN.test(trimmed)) return null;
  return trimmed;
}

/** Normalizes an external social/profile link (absolute http/https only). */
export function normalizeSocialHref(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/\u0000/g, '').trim();
  if (trimmed.length === 0 || [...trimmed].length > SETTINGS_LIMITS.socialHrefMax) return null;
  if (FORBIDDEN_URL_CHARS.test(trimmed)) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    return null;
  }
  return parsed.href;
}

function isSocialPlatform(value: unknown): value is SocialPlatform {
  return typeof value === 'string' && (SOCIAL_PLATFORMS as readonly string[]).includes(value);
}

function parseSocialLink(value: unknown): SocialLink | null {
  if (!isRecord(value)) return null;
  const { platform } = value;
  if (!isSocialPlatform(platform)) return null;
  if (typeof value.label !== 'string') return null;
  const label = value.label.replace(/\s+/g, ' ').trim();
  if (label.length === 0 || [...label].length > SETTINGS_LIMITS.socialLabelMax) return null;
  const href = normalizeSocialHref(value.href);
  if (!href) return null;
  return Object.freeze({ platform, label, href });
}

/**
 * Validates the whole settings file. Returns a frozen `SiteSettings` object or
 * `null` when `siteUrl`, `contactEmail` or any social link is invalid.
 */
export function parseSiteSettings(raw: unknown): SiteSettings | null {
  if (!isRecord(raw)) return null;
  const siteUrl = normalizeSiteUrl(raw.siteUrl);
  if (!siteUrl) return null;
  const contactEmail = normalizeContactEmail(raw.contactEmail);
  if (!contactEmail) return null;

  const socials: SocialLink[] = [];
  if (raw.socials !== undefined && raw.socials !== null) {
    if (!Array.isArray(raw.socials)) return null;
    for (const entry of raw.socials) {
      const link = parseSocialLink(entry);
      if (!link) return null;
      socials.push(link);
    }
  }

  return Object.freeze({
    siteUrl,
    contactEmail,
    socials: Object.freeze(socials) as readonly SocialLink[],
  });
}
