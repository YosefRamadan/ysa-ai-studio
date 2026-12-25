import type { APIRoute } from 'astro';
import { LOCALE_META } from '@ysa/content';
import { absoluteUrl, legalPath, LEGAL_PAGE_IDS } from '../lib/site';

interface SitemapEntry {
  readonly en: string;
  readonly ar: string;
  readonly priority: string;
}

const ENTRIES: readonly SitemapEntry[] = [
  { en: LOCALE_META.en.route, ar: LOCALE_META.ar.route, priority: '1.0' },
  ...LEGAL_PAGE_IDS.map((page) => ({
    en: legalPath('en', page),
    ar: legalPath('ar', page),
    priority: '0.3',
  })),
];

/** Static sitemap with hreflang alternates for every English/Arabic page pair. */
export const GET: APIRoute = () => {
  const lastmod = new Date().toISOString().slice(0, 10);
  const url = (location: string, entry: SitemapEntry): string => {
    const en = absoluteUrl(entry.en);
    const ar = absoluteUrl(entry.ar);
    const alternates = [
      `    <xhtml:link rel="alternate" hreflang="en" href="${en}" />`,
      `    <xhtml:link rel="alternate" hreflang="ar" href="${ar}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${en}" />`,
    ].join('\n');
    return [
      '  <url>',
      `    <loc>${absoluteUrl(location)}</loc>`,
      `    <lastmod>${lastmod}</lastmod>`,
      '    <changefreq>monthly</changefreq>',
      `    <priority>${entry.priority}</priority>`,
      alternates,
      '  </url>',
    ].join('\n');
  };

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...ENTRIES.flatMap((entry) => [url(entry.en, entry), url(entry.ar, entry)]),
    '</urlset>',
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
