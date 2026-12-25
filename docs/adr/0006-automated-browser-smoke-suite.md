# ADR-0006 — Automated browser smoke suite (Playwright) and CI

- **Status:** Accepted; superseded in part by [ADR-0009](./0009-pages-cms-and-launch-content.md) (the local admin server and admin spec were removed; the suite now runs one `astro preview` server on port 4321 and has 18 tests covering the launch content, legal pages, social links, `CNAME`/`.nojekyll` and static isolation)
- **Date:** 2026-12-24

## Context

Until now the public site and the hidden local admin were verified with manual headless-Chrome (CDP) passes whose scripts lived outside the repository. That covered real browser behaviour (boot ident, hero canvas handoff, RTL, themes, reduced motion, no-JS, mobile drawer, admin login and CRUD) but could not be repeated automatically, and nothing guarded those behaviours against regressions.

`docs/TODO.md` lists two open items: commit the headless-browser smoke pass as an automated Playwright suite, and add a CI pipeline running `npm run verify`. The workspace is a static Astro site with a local-only admin and has no server runtime, database or new production dependencies. The repository is not yet under git and has no remote, so any CI workflow can be written and reviewed but not executed locally.

## Decision

1. **Playwright as a root devDependency only.** `@playwright/test` is added to `devDependencies`; it is never imported by the public site, the admin app or any published package. No Playwright browser binaries are downloaded: the suite launches the locally installed Google Chrome with `channel: 'chrome'`, so setup stays one `npm install`.
2. **Specs live in `tests/e2e/*.spec.ts`.** They use the `.spec.ts` suffix and stay outside the Vitest `include` globs (`*.test.{ts,tsx}`), so `npm test` remains a fast Node/happy-dom run. `playwright.config.ts` is typechecked by the root `tsconfig.json` and linted by ESLint.
3. **Two servers, started by Playwright (`webServer`):**
   - the production build served by `astro preview` on `127.0.0.1:4321` (reused locally if already running; fresh in CI);
   - the hidden admin (`npm run admin`) on `127.0.0.1:4311`, an alternate port so a real admin session of the owner on the default `4310` is never disturbed, started with `ADMIN_AUTO_BUILD=0` and throwaway credentials supplied only through the environment.
4. **No credentials, test projects or screenshots in the repository.** `playwright.config.ts` generates a random admin password per run with `node:crypto`, passes it to the admin server as `ADMIN_PASSWORD` (environment credentials take precedence over `apps/admin/.data/credentials.json`) and to the worker processes as `YSA_E2E_ADMIN_PASSWORD`. The admin spec is read-only: it signs in, submits an empty project form (client-side validation only, no request) and signs out. It never calls a mutating admin endpoint, never writes `packages/content/data/projects.json` or `apps/web/public/work/`, and never reads the owner's credentials file.
5. **`npm run test:e2e` = `npm run build && playwright test`.** The suite is deliberately kept out of `check` / `verify` because it requires an installed Chrome and adds about 30 s after the build. It runs as a separate CI job after `verify`.
6. **Coverage:**
   - English desktop (1440×900, Obsidian): first-visit boot ident once then removal, repeat visit skipping the ident, theme toggle Obsidian ↔ Slate with persistence, keyboard skip link, section reveals, copy-email status and clipboard content, zero horizontal overflow, clean console.
   - Tab visibility: emulating `hidden` → `visible` events suspends the runtime (cursor unarmed while hidden) and resumes it (cursor and reveals work afterwards).
   - Arabic desktop (1440×900): RTL layout, Arabic work heading, language switch back to English, zero overflow, clean console.
   - Pixel 7 mobile: drawer focus trap, Escape + focus restore, RTL drawer navigation to `#work`, zero overflow.
   - Reduced motion: boot overlay skipped, nothing armed, static hero frame at opacity 1, clean console; no-JS (EN + AR): complete readable page with no overlay and zero overflow.
   - Admin: Arabic RTL login view, focus on the username field, valid login, empty-form validation, logout, mobile login fit, zero overflow, clean console.
   - Static outputs: sitemap, robots and public HTML never reference the admin path, port, cookie or host.
7. **CI workflow in `.github/workflows/ci.yml`.** Two jobs on `ubuntu-latest` with Node 24: `verify` (`npm ci`, `npm run format:check`, `npm run verify`) and `e2e` (`npm ci`, `npm run test:e2e`, using the Google Chrome preinstalled on GitHub-hosted runners). Triggered on push, pull requests and `workflow_dispatch`.

## Consequences

- Regressions in the public pages, themes, reduced motion, no-JS fallback, tab-visibility suspension, admin login shell or admin isolation are caught by one command: `npm run test:e2e` (15 tests, 25–29 s in this environment after the build).
- The test suite needs a locally installed Google Chrome. Contributors without Chrome can still run `npm run check` / `npm run verify`; only `test:e2e` is affected.
- One devDependency tree is added (no production bundle change; `apps/web/dist` is unchanged).
- Admin write flows (create / edit / delete with image upload and rebuild) remain covered by unit/HTTP tests in `apps/admin/src` and a recorded manual CDP end-to-end pass, not by the automated suite. Automating them would mutate tracked owner files and race with the auto-build, so that remains a deliberate gap until the admin gains an isolated data directory override.
- The CI workflow has not been executed on GitHub yet; the commands it runs (`format:check`, `verify`, `test:e2e`) pass locally on Windows.

## Alternatives considered

- **Keep manual CDP scripts (outside the repo):** rejected — not repeatable, invisible to contributors and unusable in CI.
- **Download Playwright-managed browsers (`npx playwright install chromium`):** rejected for now — a heavier setup and cache for little benefit when Chrome is already installed; `channel: 'chrome'` keeps installs light. (The Playwright CDP is still used internally by `@playwright/test`; the change is only the browser binary source.)
- **Run E2E inside `npm run verify`:** rejected — `verify` stays dependency-light and Chrome-independent; CI runs E2E as a separate job.
- **Seed or stub `projects.json` for admin create/edit/delete tests:** rejected — the admin writes to the tracked content file and rebuilds the real site; without a data-directory override the suite must stay read-only.
- **Fixed test-only password constant in the repository:** rejected — a literal password in the repo would look like a retained test credential; generating a random password per run keeps the repository free of any password.
