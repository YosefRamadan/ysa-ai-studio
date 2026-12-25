import settingsData from '../data/settings.json';
import { parseSiteSettings } from './settings';

/**
 * Site-level configuration shared by every locale.
 *
 * Values come from `packages/content/data/settings.json`, which the owner edits
 * through Pages CMS. Invalid settings fail loudly here instead of shipping a
 * broken canonical URL, contact address or social link.
 */
const parsedSettings = parseSiteSettings(settingsData);

if (!parsedSettings) {
  throw new Error(
    'Invalid packages/content/data/settings.json: siteUrl and contactEmail must be valid, and every social link needs a known platform, a label and an http(s) href.',
  );
}

export const SITE_CONFIG = Object.freeze({
  name: 'YSA STUDIO',
  shortName: 'YSA',
  ...parsedSettings,
});

export const SECTION_IDS = Object.freeze({
  top: 'top',
  studio: 'studio',
  work: 'work',
  contact: 'contact',
} as const);
