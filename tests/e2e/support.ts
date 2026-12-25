import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

export const PUBLIC_PORT = 4321;
export const PUBLIC_URL = `http://localhost:${PUBLIC_PORT}`;

export interface PageProblems {
  readonly console: string[];
  readonly pageErrors: string[];
  readonly requestFailures: string[];
}

/**
 * Collects console errors/warnings, uncaught exceptions and failed network
 * requests for a page. Software-GL driver chatter is ignored because it comes
 * from the headless environment, not from the site.
 */
export function trackProblems(page: Page): PageProblems {
  const problems: PageProblems = { console: [], pageErrors: [], requestFailures: [] };
  page.on('console', (message) => {
    if (message.type() !== 'error' && message.type() !== 'warning') return;
    const text = message.text();
    if (text.includes('GL Driver Message')) return;
    problems.console.push(`${message.type()}: ${text}`);
  });
  page.on('pageerror', (error) => {
    problems.pageErrors.push(error.message);
  });
  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText ?? 'unknown failure';
    if (failure.includes('ERR_ABORTED')) return;
    problems.requestFailures.push(`${request.method()} ${request.url()} (${failure})`);
  });
  return problems;
}

export function expectNoProblems(problems: PageProblems): void {
  expect(problems.console, 'console errors/warnings').toEqual([]);
  expect(problems.pageErrors, 'uncaught page errors').toEqual([]);
  expect(problems.requestFailures, 'failed requests').toEqual([]);
}

/** Waits until the runtime has booted and the first-visit boot overlay is gone. */
export async function waitForExperience(page: Page): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-ysa', 'ready', { timeout: 20_000 });
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
}

/** Horizontal overflow in CSS pixels; must be 0 on every viewport and state. */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/**
 * Scrolls the first match into view and waits for the shared reveal transition
 * to finish (opacity 1). Returns the locator for further assertions.
 */
export async function scrollToAndSettle(page: Page, selector: string): Promise<Locator> {
  const locator = page.locator(selector).first();
  await locator.scrollIntoViewIfNeeded();
  await expect
    .poll(async () =>
      Number(await locator.evaluate((element) => getComputedStyle(element).opacity)),
    )
    .toBe(1);
  return locator;
}
