import { useEffect } from 'react';
import { fetchSiteSettings, supabaseConfigured } from '../lib/supabase';
import type { SiteSettings } from '../lib/supabase';

export const SITE_SETTINGS_EVENT = 'ysa:settings';

export interface SiteSettingsDetail {
  readonly contactEmail?: string;
  readonly socials?: readonly { platform: string; label: string; href: string }[];
}

function applySettings(settings: SiteSettings): void {
  const email = settings.contactEmail?.trim();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href^="mailto:"]')) {
      const href = link.getAttribute('href') ?? '';
      const queryIndex = href.indexOf('?');
      const query = queryIndex >= 0 ? href.slice(queryIndex) : '';
      link.setAttribute('href', `mailto:${email}${query}`);
      if (/@/.test(link.textContent ?? '')) link.textContent = email;
    }
  }

  const socials = settings.socials ?? [];
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-social-platform]')) {
    const platform = link.dataset.socialPlatform ?? '';
    const saved = socials.find((social) => social.platform === platform);
    if (!saved) {
      link.closest('li')?.remove();
      continue;
    }
    link.setAttribute('href', saved.href);
    const label = link.querySelector('[data-social-label]');
    if (label) label.textContent = saved.label;
  }

  window.dispatchEvent(
    new CustomEvent<SiteSettingsDetail>(SITE_SETTINGS_EVENT, {
      detail: { contactEmail: email, socials },
    }),
  );
}

/** Applies saved settings to the rendered page, so edits show without a rebuild. */
export default function SiteSettingsSync(): null {
  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    fetchSiteSettings()
      .then((settings) => {
        if (active && settings) applySettings(settings);
      })
      .catch(() => {
        // Keep the build-time values when Supabase is unreachable.
      });
    return () => {
      active = false;
    };
  }, []);

  return null;
}
