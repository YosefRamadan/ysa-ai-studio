import { describe, expect, it } from 'vitest';
import { SITE_CONFIG } from '@ysa/content';
import {
  LEGAL_PAGE_IDS,
  absoluteUrl,
  canonicalUrl,
  contactEmail,
  contactMailto,
  legalPath,
  resolveContactEmail,
  resolveSiteUrl,
  siteUrl,
} from './site';

const FALLBACK_URL = 'https://ysa.ai.studio';
const FALLBACK_EMAIL = 'studioysa9@gmail.com';
const PLACEHOLDER_PATTERN = /\.example\b|example\.(?:com|org|net)|localhost|placeholder/i;

describe('resolveSiteUrl', () => {
  it('falls back to the configured default when the override is missing or blank', () => {
    expect(resolveSiteUrl(undefined, FALLBACK_URL)).toBe(FALLBACK_URL);
    expect(resolveSiteUrl('', FALLBACK_URL)).toBe(FALLBACK_URL);
    expect(resolveSiteUrl('   ', FALLBACK_URL)).toBe(FALLBACK_URL);
  });

  it('normalizes valid http(s) overrides', () => {
    expect(resolveSiteUrl(' https://studio.example.org/ ', FALLBACK_URL)).toBe(
      'https://studio.example.org',
    );
    expect(resolveSiteUrl('https://yoseframadan.github.io/portfolio/', FALLBACK_URL)).toBe(
      'https://yoseframadan.github.io/portfolio',
    );
    expect(resolveSiteUrl('http://localhost:4321', FALLBACK_URL)).toBe('http://localhost:4321');
  });

  it('throws an actionable error for invalid overrides instead of shipping them', () => {
    const invalid = [
      'ysa.ai.studio',
      'ftp://ysa.ai.studio',
      'mailto:studioysa9@gmail.com',
      'https://user:secret@ysa.ai.studio',
      'https://ysa.ai.studio/?ref=1',
      'https://ysa.ai.studio/#top',
      'https://ysa.ai.st udio',
      'javascript:alert(1)',
    ];
    for (const value of invalid) {
      expect(() => resolveSiteUrl(value, FALLBACK_URL), value).toThrow(/Invalid PUBLIC_SITE_URL/);
    }
  });
});

describe('resolveContactEmail', () => {
  it('falls back to the configured default when the override is missing or blank', () => {
    expect(resolveContactEmail(undefined, FALLBACK_EMAIL)).toBe(FALLBACK_EMAIL);
    expect(resolveContactEmail('', FALLBACK_EMAIL)).toBe(FALLBACK_EMAIL);
    expect(resolveContactEmail('  ', FALLBACK_EMAIL)).toBe(FALLBACK_EMAIL);
  });

  it('trims valid overrides and rejects malformed addresses', () => {
    expect(resolveContactEmail('  hello@studio.example.org ', FALLBACK_EMAIL)).toBe(
      'hello@studio.example.org',
    );
    for (const value of ['studioysa9', 'studio@ysa', 'studio ysa@gmail.com', 'a@b.com\ncc@d.com']) {
      expect(() => resolveContactEmail(value, FALLBACK_EMAIL), value).toThrow(
        /Invalid PUBLIC_CONTACT_EMAIL/,
      );
    }
  });
});

describe('launch settings', () => {
  it('ships the owner-provided real defaults instead of placeholders', () => {
    expect(SITE_CONFIG.siteUrl).toBe('https://ysa.ai.studio');
    expect(SITE_CONFIG.contactEmail).toBe('studioysa9@gmail.com');
    expect(SITE_CONFIG.socials.map((social) => social.platform)).toEqual(['linkedin', 'github']);
    expect(SITE_CONFIG.socials.map((social) => social.href)).toEqual([
      'https://www.linkedin.com/in/yosef-ramadan-241264453/',
      'https://github.com/YosefRamadan/',
    ]);
    expect(SITE_CONFIG.siteUrl).not.toMatch(PLACEHOLDER_PATTERN);
    expect(SITE_CONFIG.contactEmail).not.toMatch(PLACEHOLDER_PATTERN);
    for (const social of SITE_CONFIG.socials) {
      expect(social.href).not.toMatch(PLACEHOLDER_PATTERN);
    }
    expect(contactEmail).not.toMatch(PLACEHOLDER_PATTERN);
  });
});

describe('URL helpers', () => {
  it('builds absolute URLs from the effective site URL', () => {
    expect(absoluteUrl('/privacy/')).toBe(`${siteUrl}/privacy/`);
    expect(absoluteUrl('terms/')).toBe(`${siteUrl}/terms/`);
    expect(canonicalUrl('/')).toBe(`${siteUrl}/`);
  });

  it('maps legal pages to locale-aware paths', () => {
    expect(LEGAL_PAGE_IDS).toEqual(['privacy', 'terms']);
    expect(legalPath('en', 'privacy')).toBe('/privacy/');
    expect(legalPath('en', 'terms')).toBe('/terms/');
    expect(legalPath('ar', 'privacy')).toBe('/ar/privacy/');
    expect(legalPath('ar', 'terms')).toBe('/ar/terms/');
  });

  it('builds a localized mailto link with the effective contact address', () => {
    const link = contactMailto('en');
    expect(link.startsWith(`mailto:${contactEmail}?subject=`)).toBe(true);
    expect(decodeURIComponent(link)).toContain('Project inquiry — YSA STUDIO');
    expect(decodeURIComponent(contactMailto('ar'))).toContain('استفسار');
  });
});
