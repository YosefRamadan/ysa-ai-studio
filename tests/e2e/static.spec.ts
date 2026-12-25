import { expect, test } from '@playwright/test';

test('sitemap, robots, CNAME, .nojekyll and public HTML are launch-ready and never reference an admin', async ({
  request,
}) => {
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBe(true);
  const sitemapText = await sitemap.text();
  for (const route of [
    'https://ysa.ai.studio/',
    'https://ysa.ai.studio/ar/',
    'https://ysa.ai.studio/privacy/',
    'https://ysa.ai.studio/ar/privacy/',
    'https://ysa.ai.studio/terms/',
    'https://ysa.ai.studio/ar/terms/',
  ]) {
    expect(sitemapText, `sitemap should list ${route}`).toContain(`<loc>${route}</loc>`);
  }
  expect(sitemapText).toContain('hreflang="x-default" href="https://ysa.ai.studio/privacy/"');
  expect(sitemapText).toContain('hreflang="x-default" href="https://ysa.ai.studio/terms/"');
  expect(sitemapText).not.toMatch(/admin|4310|4311/i);

  const robots = await request.get('/robots.txt');
  expect(robots.ok()).toBe(true);
  const robotsText = await robots.text();
  expect(robotsText).toContain('User-agent: *');
  expect(robotsText).toContain('Allow: /');
  expect(robotsText).toContain('Sitemap: https://ysa.ai.studio/sitemap.xml');
  expect(robotsText).not.toMatch(/admin|4310|4311/i);

  const cname = await request.get('/CNAME');
  expect(cname.ok()).toBe(true);
  expect((await cname.text()).trim()).toBe('ysa.ai.studio');

  const noJekyll = await request.get('/.nojekyll');
  expect(noJekyll.ok()).toBe(true);
  expect(await noJekyll.text()).toBe('');

  for (const route of [
    '/',
    '/ar/',
    '/privacy/',
    '/terms/',
    '/ar/privacy/',
    '/ar/terms/',
    '/404.html',
  ]) {
    const response = await request.get(route);
    expect(response.ok(), `route ${route}`).toBe(true);
    const html = await response.text();
    expect(html, `route ${route}`).not.toMatch(/\/admin|4310|4311|ysa_admin_session/);
    expect(html, `route ${route}`).not.toMatch(/ysastudio\.example|hello@ysastudio|hello@example/i);
  }

  for (const route of ['/privacy/', '/terms/', '/ar/privacy/', '/ar/terms/']) {
    const response = await request.get(route);
    const html = await response.text();
    expect(html, `route ${route}`).not.toContain('id="boot"');
    expect(html, `route ${route}`).not.toMatch(/<astro-island/);
  }
});
