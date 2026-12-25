import type { APIRoute } from 'astro';
import { siteUrl } from '../lib/site';

/**
 * GitHub Pages custom domain file. It is generated from the effective
 * `siteUrl` (Pages CMS settings, overridable through `PUBLIC_SITE_URL`), so
 * the domain is configured in one place only.
 */
export const GET: APIRoute = () => {
  const host = new URL(siteUrl).host;
  return new Response(`${host}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
