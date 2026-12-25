import { describe, expect, it } from 'vitest';
import {
  normalizeContactEmail,
  normalizeSiteUrl,
  normalizeSocialHref,
  parseSiteSettings,
} from './settings';

const VALID_SETTINGS = {
  siteUrl: 'https://ysa.ai.studio',
  contactEmail: 'studioysa9@gmail.com',
  socials: [
    {
      platform: 'linkedin',
      label: 'LinkedIn',
      href: 'https://www.linkedin.com/in/yosef-ramadan-241264453/',
    },
    { platform: 'github', label: 'GitHub', href: 'https://github.com/YosefRamadan/' },
  ],
};

describe('normalizeSiteUrl', () => {
  it('normalizes http/https URLs and strips trailing slashes', () => {
    expect(normalizeSiteUrl('https://ysa.ai.studio')).toBe('https://ysa.ai.studio');
    expect(normalizeSiteUrl('https://ysa.ai.studio/')).toBe('https://ysa.ai.studio');
    expect(normalizeSiteUrl('  https://YSA.ai.studio///  ')).toBe('https://ysa.ai.studio');
    expect(normalizeSiteUrl('http://localhost:4321/')).toBe('http://localhost:4321');
    expect(normalizeSiteUrl('https://example.com/studio/')).toBe('https://example.com/studio');
  });

  it('rejects non-http, relative and ambiguous URLs', () => {
    for (const value of [
      undefined,
      null,
      42,
      '',
      '   ',
      'ysa.ai.studio',
      'ftp://ysa.ai.studio',
      'javascript:alert(1)',
      'mailto:studioysa9@gmail.com',
      'https://',
      'https://user:pass@ysa.ai.studio',
      'https://ysa.ai.studio/?a=1',
      'https://ysa.ai.studio/#top',
      'https://ysa.ai.studio/a b',
      'https://ysa.ai.studio/a\nb',
    ]) {
      expect(normalizeSiteUrl(value), JSON.stringify(value)).toBeNull();
    }
  });
});

describe('normalizeContactEmail', () => {
  it('trims a valid address', () => {
    expect(normalizeContactEmail('  studioysa9@gmail.com  ')).toBe('studioysa9@gmail.com');
    expect(normalizeContactEmail('Studio.YSA+web@example.co.uk')).toBe(
      'Studio.YSA+web@example.co.uk',
    );
  });

  it('rejects malformed or overlong addresses', () => {
    for (const value of [
      undefined,
      null,
      42,
      '',
      '   ',
      'studioysa9',
      'studioysa9@',
      '@gmail.com',
      'studio ysa9@gmail.com',
      'studioysa9@gmail',
      'studioysa9@gmail.com\nstudioysa9@gmail.com',
      `${'a'.repeat(250)}@example.com`,
    ]) {
      expect(normalizeContactEmail(value), JSON.stringify(value)).toBeNull();
    }
  });
});

describe('normalizeSocialHref', () => {
  it('accepts absolute http/https links and returns the normalized URL', () => {
    expect(normalizeSocialHref('https://github.com/YosefRamadan/')).toBe(
      'https://github.com/YosefRamadan/',
    );
    expect(normalizeSocialHref('  https://example.com  ')).toBe('https://example.com/');
    expect(normalizeSocialHref('http://example.com/profile?id=1')).toBe(
      'http://example.com/profile?id=1',
    );
  });

  it('rejects relative, non-http and whitespace-containing values', () => {
    for (const value of [
      undefined,
      null,
      42,
      '',
      'github.com/YosefRamadan',
      '/in/yosef',
      'javascript:alert(1)',
      'ftp://example.com',
      'https://example.com/a b',
      'https://example.com/a\nb',
      `https://example.com/${'a'.repeat(2100)}`,
    ]) {
      expect(normalizeSocialHref(value), JSON.stringify(value)).toBeNull();
    }
  });
});

describe('parseSiteSettings', () => {
  it('parses and freezes valid settings, normalizing URL, email and labels', () => {
    const parsed = parseSiteSettings({
      siteUrl: ' https://ysa.ai.studio/ ',
      contactEmail: ' studioysa9@gmail.com ',
      socials: [
        {
          platform: 'linkedin',
          label: '  LinkedIn   Profile ',
          href: '  https://www.linkedin.com/in/yosef-ramadan-241264453/  ',
        },
        { platform: 'website', label: 'Journal', href: 'https://example.com' },
      ],
    });
    expect(parsed).toEqual({
      siteUrl: 'https://ysa.ai.studio',
      contactEmail: 'studioysa9@gmail.com',
      socials: [
        {
          platform: 'linkedin',
          label: 'LinkedIn Profile',
          href: 'https://www.linkedin.com/in/yosef-ramadan-241264453/',
        },
        { platform: 'website', label: 'Journal', href: 'https://example.com/' },
      ],
    });
    expect(Object.isFrozen(parsed)).toBe(true);
    expect(Object.isFrozen(parsed?.socials)).toBe(true);
    expect(Object.isFrozen(parsed?.socials[0])).toBe(true);
  });

  it('treats a missing or empty socials list as valid', () => {
    const base = { siteUrl: VALID_SETTINGS.siteUrl, contactEmail: VALID_SETTINGS.contactEmail };
    expect(parseSiteSettings(base)?.socials).toEqual([]);
    expect(parseSiteSettings({ ...base, socials: [] })?.socials).toEqual([]);
    expect(parseSiteSettings({ ...base, socials: null })?.socials).toEqual([]);
  });

  it('parses the real launch settings file defaults', () => {
    expect(parseSiteSettings(VALID_SETTINGS)).toEqual(VALID_SETTINGS);
  });

  it('returns null when the root, site URL, email or socials are invalid', () => {
    expect(parseSiteSettings(null)).toBeNull();
    expect(parseSiteSettings('settings')).toBeNull();
    expect(parseSiteSettings([])).toBeNull();
    expect(parseSiteSettings({ ...VALID_SETTINGS, siteUrl: 'ftp://ysa.ai.studio' })).toBeNull();
    expect(parseSiteSettings({ ...VALID_SETTINGS, siteUrl: '' })).toBeNull();
    expect(parseSiteSettings({ ...VALID_SETTINGS, contactEmail: 'not-an-email' })).toBeNull();
    expect(parseSiteSettings({ ...VALID_SETTINGS, socials: 'nope' })).toBeNull();
    expect(parseSiteSettings({ ...VALID_SETTINGS, socials: [null] })).toBeNull();
    expect(
      parseSiteSettings({
        ...VALID_SETTINGS,
        socials: [{ platform: 'myspace', label: 'MySpace', href: 'https://example.com' }],
      }),
    ).toBeNull();
    expect(
      parseSiteSettings({
        ...VALID_SETTINGS,
        socials: [{ platform: 'github', label: '   ', href: 'https://github.com/x' }],
      }),
    ).toBeNull();
    expect(
      parseSiteSettings({
        ...VALID_SETTINGS,
        socials: [{ platform: 'github', label: 'x'.repeat(61), href: 'https://github.com/x' }],
      }),
    ).toBeNull();
    expect(
      parseSiteSettings({
        ...VALID_SETTINGS,
        socials: [{ platform: 'github', label: 'GitHub', href: 'github.com/x' }],
      }),
    ).toBeNull();
    expect(
      parseSiteSettings({
        ...VALID_SETTINGS,
        socials: [{ platform: 'github', label: 'GitHub', href: 'javascript:alert(1)' }],
      }),
    ).toBeNull();
  });
});
