import { devices, expect, test } from '@playwright/test';
import {
  expectNoProblems,
  horizontalOverflow,
  scrollToAndSettle,
  trackProblems,
  waitForExperience,
} from './support';

test.describe('English desktop · Obsidian', () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });

  test('first visit plays the boot ident once and then reveals the full page', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#boot')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-ysa', 'ready', { timeout: 20_000 });
    await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
    expect(await page.locator('html').getAttribute('data-boot')).toBeNull();
    expect(await page.evaluate(() => sessionStorage.getItem('ysa:booted'))).toBe('1');

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('#hero-title')).toBeVisible();
    await expect(page.locator('canvas.hero__canvas')).toHaveAttribute('data-scene-ready', 'true');

    const project = await scrollToAndSettle(page, '.work__list .project');
    await expect(project.locator('h3')).toHaveText('YSA STUDIO Platform');
    await expect(project.locator('.case-visual')).toBeVisible();
    await expect(project.locator('.project-showcase')).toHaveCount(0);
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('repeat visit skips the boot ident and keeps content visible', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    // The server markup still contains #boot, but the session flag keeps it
    // from arming and the runtime removes it without any animation.
    await expect(page.locator('#boot')).toBeHidden();
    await waitForExperience(page);
    expect(await page.locator('html').getAttribute('data-boot')).toBeNull();
    await expect(page.locator('#hero-title')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('becoming hidden suspends the runtime and becoming visible resumes it', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);
    await expect(page.locator('canvas.hero__canvas')).toHaveAttribute('data-scene-ready', 'true');
    const setVisibility = (state: 'hidden' | 'visible'): Promise<void> =>
      page.evaluate((next) => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => next,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      }, state);

    // Headless Chrome keeps every page "visible", so the visibility state is
    // emulated; the real bootstrap listener and the real kernel still react.
    await setVisibility('hidden');
    await page.waitForTimeout(300);
    // The kernel is suspended, so the Interaction Engine drops pointer input
    // and the Cursor Engine stays unarmed.
    await page.mouse.move(220, 220);
    await page.waitForTimeout(200);
    expect(await page.locator('html').getAttribute('data-cursor')).toBeNull();

    await setVisibility('visible');
    await page.waitForTimeout(300);
    await page.mouse.move(320, 320);
    await expect(page.locator('html')).toHaveAttribute('data-cursor', 'custom');

    // After the resume cycle the hero scene and scroll reveals still work.
    await expect(page.locator('canvas.hero__canvas')).toHaveAttribute('data-scene-ready', 'true');
    const project = await scrollToAndSettle(page, '.work__list .project');
    await expect(project.locator('h3')).toHaveText('YSA STUDIO Platform');
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('theme toggle switches Obsidian → Slate and persists across reloads', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);

    const html = page.locator('html');
    const toggle = page.locator('.ysa-theme-toggle');
    await expect(html).toHaveAttribute('data-theme', 'obsidian');
    await expect(toggle).toHaveAttribute('data-ready', 'true');
    const obsidianBg = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--ysa-color-bg').trim(),
    );
    await toggle.click();
    await expect(html).toHaveAttribute('data-theme', 'slate');
    const slateBg = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--ysa-color-bg').trim(),
    );
    expect(slateBg).not.toBe(obsidianBg);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForExperience(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'slate');
    await expect(page.locator('.ysa-theme-toggle')).toHaveAttribute('data-ready', 'true');
    await page.locator('.ysa-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'obsidian');
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('keyboard: the skip link is the first stop and jumps to the main content', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);

    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#main');
  });

  test('sections reveal, nothing overflows and copy-email announces its state', async ({
    page,
  }) => {
    const problems = trackProblems(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);
    expect(await horizontalOverflow(page)).toBe(0);

    await scrollToAndSettle(page, '#studio-title');
    await expect(page.locator('.capability-list li')).toHaveCount(6);

    const project = await scrollToAndSettle(page, '.work__list .project');
    await expect(project.locator('h3')).toHaveText('YSA STUDIO Platform');
    await expect(project.locator('.case-visual')).toBeVisible();
    const slot = await scrollToAndSettle(page, '.open-slot');
    await expect(slot.locator('#open-slot-title')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);

    const emailLink = page.locator('.contact__email');
    await expect(emailLink).toHaveText('studioysa9@gmail.com');
    await expect(emailLink).toHaveAttribute('href', /^mailto:studioysa9@gmail\.com\?subject=/);
    const email = (await emailLink.textContent())?.trim() ?? '';
    await scrollToAndSettle(page, '.contact__actions-row');
    await page.locator('.contact-actions__button').click();
    // Read the status attribute and live-region text together: the "copied"
    // state resets after 2.4 s, so two separate assertions can race on a slow
    // main thread. A single poll observes one consistent render.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const actions = document.querySelector('.contact-actions');
          const status = document.querySelector('#contact-copy-status');
          return `${actions?.getAttribute('data-copy-status') ?? ''}|${status?.textContent?.trim() ?? ''}`;
        }),
      )
      .toBe('copied|Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(email);
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('contact and footer expose the real social profiles and legal links', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);

    await scrollToAndSettle(page, '.contact__social');
    const contactSocial = page.locator('.contact__social .social-links__link');
    await expect(contactSocial).toHaveCount(2);
    await expect(contactSocial.nth(0)).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/yosef-ramadan-241264453/',
    );
    await expect(contactSocial.nth(1)).toHaveAttribute('href', 'https://github.com/YosefRamadan/');
    for (const link of [contactSocial.nth(0), contactSocial.nth(1)]) {
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await expect(contactSocial.nth(0)).toContainText('LinkedIn');
    await expect(contactSocial.nth(1)).toContainText('GitHub');
    await expect(contactSocial.nth(0)).toContainText('(Opens in a new tab)');

    const footer = page.locator('.footer__social');
    await footer.scrollIntoViewIfNeeded();
    await expect(footer.locator('.social-links__link')).toHaveCount(2);
    await expect(footer.locator('.social-links__link').nth(1)).toHaveAttribute(
      'href',
      'https://github.com/YosefRamadan/',
    );
    await expect(footer.locator('a[href="/privacy/"]')).toHaveText('Privacy policy');
    await expect(footer.locator('a[href="/terms/"]')).toHaveText('Terms of use');
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('footer grid adapts from four columns to two to one without overflow', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);

    const columns = (): Promise<number> =>
      page.evaluate(() => {
        const inner = document.querySelector('.footer__inner');
        if (!inner) return -1;
        return getComputedStyle(inner).gridTemplateColumns.split(' ').filter(Boolean).length;
      });

    expect(await columns()).toBe(4);
    await page.setViewportSize({ width: 900, height: 900 });
    await expect.poll(columns).toBe(2);
    await page.setViewportSize({ width: 412, height: 900 });
    await expect.poll(columns).toBe(1);
    await expect(page.locator('.footer__social a[href="/privacy/"]')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('privacy and terms pages are static, linked from the footer and localize their alternates', async ({
    page,
  }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);

    const footer = page.locator('.footer__social');
    await footer.scrollIntoViewIfNeeded();
    await expect(footer.locator('a[href="/privacy/"]')).toHaveText('Privacy policy');
    await expect(footer.locator('a[href="/terms/"]')).toHaveText('Terms of use');
    await footer.locator('a[href="/privacy/"]').click();

    await expect(page).toHaveURL(/\/privacy\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('h1')).toHaveText('Privacy policy');
    await expect(page.locator('.legal__section')).toHaveCount(6);
    await expect(page.locator('.legal__updated-value')).toHaveText('24 December 2026');
    await expect(page.locator('#boot')).toHaveCount(0);
    const langSwitch = page.locator('.legal__bar .ysa-lang-switch');
    await expect(langSwitch).toHaveAttribute('href', '/ar/privacy/');
    await expect(langSwitch).toHaveAttribute('hreflang', 'ar');
    const mail = page.locator('.legal__actions a[href^="mailto:"]');
    await expect(mail).toHaveCount(1);
    await expect(mail).toHaveAttribute('href', /^mailto:studioysa9@gmail\.com\?subject=/);
    await expect(page.locator('.legal__actions a[href="/"]')).toContainText('Back to home');
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);

    await page.goto('/terms/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toHaveText('Terms of use');
    await expect(page.locator('.legal__section')).toHaveCount(6);
    await expect(page.locator('.legal__bar .ysa-lang-switch')).toHaveAttribute(
      'href',
      '/ar/terms/',
    );
    await expect(page.locator('.legal__actions a[href="/"]')).toContainText('Back to home');
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });
});

test.describe('Arabic desktop · RTL', () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });

  test('renders Arabic RTL content, keeps overflow at zero and switches back to English', async ({
    page,
  }) => {
    const problems = trackProblems(page);
    await page.goto('/ar/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);

    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(await horizontalOverflow(page)).toBe(0);

    await expect(page.locator('.contact__email')).toHaveText('studioysa9@gmail.com');
    await expect(page.locator('.contact__social .social-links__link')).toHaveCount(2);
    await expect(page.locator('.footer__social .social-links__link')).toHaveCount(2);
    await expect(page.locator('.footer__social a[href="/ar/privacy/"]')).toHaveText(
      /[\u0600-\u06FF]/,
    );
    await expect(page.locator('.footer__social a[href="/ar/terms/"]')).toHaveText(
      /[\u0600-\u06FF]/,
    );

    const project = await scrollToAndSettle(page, '.work__list .project');
    const heading = project.locator('h3');
    await expect(heading).toContainText('YSA STUDIO');
    await expect(heading).toContainText(/[\u0600-\u06FF]/);
    await expect(project.locator('.case-visual')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);

    // Returning to the top brings the auto-hiding header back before switching language.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator('header.nav')).toHaveAttribute('data-hidden', 'false');
    const langSwitch = page.locator('.nav__lang');
    await expect(langSwitch).toHaveAttribute('href', '/');
    await langSwitch.click();
    await expect(page).toHaveURL(/\/$/);
    await waitForExperience(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('Arabic legal pages render RTL and switch back to the English version', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto('/ar/privacy/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('h1')).toHaveText(/[\u0600-\u06FF]/);
    await expect(page.locator('.legal__section')).toHaveCount(6);
    await expect(page.locator('#boot')).toHaveCount(0);
    const langSwitch = page.locator('.legal__bar .ysa-lang-switch');
    await expect(langSwitch).toHaveAttribute('href', '/privacy/');
    await expect(langSwitch).toHaveAttribute('hreflang', 'en');
    await expect(page.locator('.legal__actions a[href^="mailto:"]')).toHaveAttribute(
      'href',
      /^mailto:studioysa9@gmail\.com\?subject=/,
    );
    await expect(page.locator('.legal__actions a[href="/ar/"]')).toContainText(/[\u0600-\u06FF]/);
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);

    await page.goto('/ar/terms/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toHaveText(/[\u0600-\u06FF]/);
    await expect(page.locator('.legal__section')).toHaveCount(6);
    await expect(page.locator('.legal__bar .ysa-lang-switch')).toHaveAttribute('href', '/terms/');
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });
});

const pixel7 = devices['Pixel 7'];
if (!pixel7) throw new Error('Playwright is missing the Pixel 7 device descriptor.');

test.describe('Mobile · Pixel 7', () => {
  // defaultBrowserType only belongs at project/top level; the rest of the
  // Pixel 7 descriptor (viewport, DPR, touch, mobile UA) is used here.
  test.use({
    viewport: pixel7.viewport,
    deviceScaleFactor: pixel7.deviceScaleFactor,
    isMobile: pixel7.isMobile,
    hasTouch: pixel7.hasTouch,
    userAgent: pixel7.userAgent,
    colorScheme: 'dark',
  });

  test('EN mobile: the drawer traps focus, closes on Escape and restores focus', async ({
    page,
  }) => {
    const problems = trackProblems(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);
    expect(await horizontalOverflow(page)).toBe(0);

    const menuButton = page.locator('.nav__menu-button');
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await menuButton.click();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    const drawer = page.locator('#nav-drawer');
    await expect(drawer).toBeVisible();
    await expect(page.locator('.nav-drawer__close')).toBeFocused();

    // Shift+Tab from the first focusable wraps to the last one inside the panel.
    await page.keyboard.press('Shift+Tab');
    expect(
      await page.evaluate(() => Boolean(document.activeElement?.closest('.nav-drawer__panel'))),
    ).toBe(true);

    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect(menuButton).toBeFocused();
    expect(await horizontalOverflow(page)).toBe(0);

    await scrollToAndSettle(page, '.work__list .project');
    expect(await horizontalOverflow(page)).toBe(0);

    await page.locator('.footer__social').scrollIntoViewIfNeeded();
    await expect(page.locator('.footer__social .social-links__link')).toHaveCount(2);
    await expect(page.locator('.footer__social a[href="/privacy/"]')).toBeVisible();
    await expect(page.locator('.footer__social a[href="/terms/"]')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });

  test('AR mobile: the RTL drawer navigates to the work section', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto('/ar/', { waitUntil: 'domcontentloaded' });
    await waitForExperience(page);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(await horizontalOverflow(page)).toBe(0);

    await page.locator('.nav__menu-button').click();
    const drawer = page.locator('#nav-drawer');
    await expect(drawer).toBeVisible();
    await drawer.locator('.nav-drawer__link[href="#work"]').click();
    await expect(drawer).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#work');
    await expect(page.locator('.work__list .project').first().locator('h3')).toContainText(
      /[\u0600-\u06FF]/,
    );
    expect(await horizontalOverflow(page)).toBe(0);
    expectNoProblems(problems);
  });
});
