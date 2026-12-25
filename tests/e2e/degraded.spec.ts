import { expect, test } from '@playwright/test';
import { expectNoProblems, horizontalOverflow, trackProblems, waitForExperience } from './support';

test.describe('Reduced motion', () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });

  test('skips the boot ident, never arms reveals and renders a static hero frame', async ({
    page,
  }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    // The inline guard never marks the overlay pending under reduced motion.
    expect(await page.locator('html').getAttribute('data-boot')).toBeNull();
    await waitForExperience(page);
    expect(await page.locator('html').getAttribute('data-boot')).toBeNull();

    await expect(page.locator('.ysa-reveal--armed')).toHaveCount(0);
    await expect(page.locator('.work__list .project').first()).toHaveCSS('opacity', '1');
    await expect(page.locator('canvas.hero__canvas')).toHaveAttribute('data-scene-ready', 'true');
    await expect(page.locator('canvas.hero__canvas')).toHaveCSS('opacity', '1');
    await expect(page.locator('#hero-title')).toHaveCSS('opacity', '1');
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });
});

test.describe('Without JavaScript', () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
    javaScriptEnabled: false,
  });

  test('EN: the boot overlay stays hidden and the full static content is readable', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('#boot')).toBeHidden();
    await expect(page.locator('#hero-title')).toBeVisible();

    const project = page.locator('.work__list .project').first();
    await expect(project.locator('h3')).toHaveText('YSA STUDIO Platform');
    await expect(project.locator('.case-visual')).toBeVisible();
    await expect(project).toHaveCSS('opacity', '1');
    await expect(page.locator('#contact .contact__email')).toBeVisible();
    await expect(page.locator('#contact .contact__email')).toHaveText('studioysa9@gmail.com');
    await expect(page.locator('.contact__social .social-links__link')).toHaveCount(2);
    await expect(page.locator('.footer__social .social-links__link')).toHaveCount(2);
    await expect(page.locator('.footer__social a[href="/privacy/"]')).toBeVisible();
    await expect(page.locator('.footer__social a[href="/terms/"]')).toBeVisible();
    await expect(page.locator('.nav__links')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
  });

  test('AR: the RTL page is fully readable without JavaScript', async ({ page }) => {
    await page.goto('/ar/', { waitUntil: 'load' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#boot')).toBeHidden();
    const heading = page.locator('#project-ysa-studio-platform-title');
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/[\u0600-\u06FF]/);
    await expect(page.locator('.work__list .project').first()).toHaveCSS('opacity', '1');
    await expect(page.locator('.footer__social a[href="/ar/privacy/"]')).toBeVisible();
    await expect(page.locator('.footer__social a[href="/ar/terms/"]')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
  });

  test('EN and AR legal pages are fully readable without JavaScript', async ({ page }) => {
    await page.goto('/privacy/', { waitUntil: 'load' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('h1')).toHaveText('Privacy policy');
    await expect(page.locator('#boot')).toHaveCount(0);
    await expect(page.locator('.legal__section')).toHaveCount(6);
    await expect(page.locator('.legal__updated')).toBeVisible();
    const mail = page.locator('.legal__actions a[href^="mailto:"]');
    await expect(mail).toBeVisible();
    await expect(mail).toHaveAttribute('href', /^mailto:studioysa9@gmail\.com/);
    await expect(page.locator('.legal__bar .ysa-lang-switch')).toHaveAttribute(
      'href',
      '/ar/privacy/',
    );
    expect(await horizontalOverflow(page)).toBe(0);

    await page.goto('/ar/terms/', { waitUntil: 'load' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('h1')).toHaveText(/[\u0600-\u06FF]/);
    await expect(page.locator('.legal__section')).toHaveCount(6);
    await expect(page.locator('.legal__contact')).toBeVisible();
    await expect(page.locator('.legal__bar .ysa-lang-switch')).toHaveAttribute('href', '/terms/');
    expect(await horizontalOverflow(page)).toBe(0);
  });
});
