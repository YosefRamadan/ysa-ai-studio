# ADR-0009 — Hosted admin (Pages CMS), unified content model and GitHub Pages launch

- **Status:** Accepted
- **Date:** 2026-12-24
- **Supersedes:** [ADR-0005](./0005-local-single-user-admin.md) — the local admin app is retired.
- **Replaces the data model of:** [ADR-0007](./0007-light-and-dark-screenshots.md) and [ADR-0008](./0008-project-website-link.md). The public light/dark screenshot showcase and the optional project website link stay; their project data is now stored in the unified `projects.json` version 4 shape described below.
- **Related:** [ADR-0002](./0002-static-shell-react-islands-lazy-runtime.md) (static shell, selective islands), [ADR-0006](./0006-automated-browser-smoke-suite.md) (browser smoke suite).

## Context

The portfolio is ready for launch on `https://ysa.ai.studio` (GitHub Pages, repository owned by `YosefRamadan`). The owner needs to edit **every** public detail — site copy in English and Arabic, contact details, domain, social links, legal pages, the flagship case study and future projects — from a hosted admin on any device, without running a local server, committing secrets or giving the static site a backend.

The previous local admin (`apps/admin`, ADR-0005) only handled projects, stored passwords in a gitignored local file, and could not edit copy, settings, legal text or the flagship. It also kept project copy outside the main content source (`packages/content/src/locales/*.ts`), which meant two places had to be edited and tested for bilingual parity.

The launch also needs a real domain contact configuration, env overrides, privacy/terms pages, social links, a sitemap covering legal routes and a GitHub Actions workflow that publishes the static build to GitHub Pages with a custom domain.

## Decision

1. **Hosted admin: Pages CMS (app.pagescms.org).**
   - Pages CMS is a free, hosted, Git-based CMS. The owner signs in with GitHub, opens the repository and edits tracked JSON files through a form generated from `.pages.yml` at the repository root. Each save is a commit; no database, server or secret is added to this repository.
   - `.pages.yml` configures four content entries and one media library:
     - **Site settings** (`packages/content/data/settings.json`): `siteUrl`, `contactEmail`, and a repeatable list of social links (`platform`, `label`, `href`).
     - **Site copy** (`packages/content/data/site.json`): the English and Arabic `SiteContent` copy (root-localized `{ en, ar }`), with every visible string, link label, status label and legal footer label editable.
     - **Legal pages** (`packages/content/data/legal.json`): root-localized privacy policy and terms of use, each with title, lead, update date, sections and contact wording.
     - **Projects** (`packages/content/data/projects.json`): `version: 4` plus the project list, including the flagship platform card. Localized fields use `{ en, ar }`; lists (`highlights`, `stack`) are separate lists per language; screenshots pick files from the `work` media library.
   - The media library maps `apps/web/public/work` to `/work`, accepts WebP/PNG/JPG/JPEG up to 8 MB, and renames uploads to URL-safe names. The filename pattern accepted by the content parser is `/work/<slug>.(webp|png|jpg|jpeg)`.
   - Fixed files use `operations: false` so editors cannot create, rename or delete them accidentally. A sidebar action runs the `deploy.yml` workflow for a manual redeploy.
   - No credentials, tokens, sessions or custom in-site admin are stored in or shipped with the site. `apps/admin` is removed from the workspace; the legacy gitignored `apps/admin/.data/` folder is left untouched on the owner's machine and is never committed.

2. **One typed content source (`packages/content`).**
   - `data/settings.json` → `parseSiteSettings` → frozen `SITE_CONFIG` (`name`, `shortName`, `siteUrl`, `contactEmail`, `socials`). `resolveSiteUrl` and `resolveContactEmail` apply optional `PUBLIC_SITE_URL` / `PUBLIC_CONTACT_EMAIL` build overrides in `apps/web/src/lib/site.ts`; missing or blank overrides fall back to the data defaults, invalid overrides fail the build loudly, and trailing slashes are stripped from the URL.
   - `data/site.json` → validated/frozen `CONTENT[locale]`. The `work.projects` array is gone from the copy; legal pages are exposed on `SiteContent.legal`. The old `src/locales/*.ts` files are removed so copy is not duplicated.
   - `data/projects.json` → `parseProjectsFile` (v4 only, pure and tolerant of optional field mistakes) → `getProjects(locale)`. Required fields are validated (`id`, `status`, `year`, localized `title` and `summary`); optional localized fields, lists, layers, website and screenshot refs are included only when complete and valid. The flagship id `ysa-studio-platform` is pinned first by `assembleProjects`, then the remaining projects render in file order (the list order in Pages CMS is the display order).
   - Screenshots are stored as paths only. `apps/web/src/lib/project-images.ts` (server/build side) reads WebP, PNG and JPEG headers from `apps/web/public/work` at build time and adds optional `width` / `height` attributes to `ProjectContent.screens`; unreadable files simply omit the attributes. The content package stays free of Node/fs APIs.
   - Client islands (`NavIsland`, `ContactActions`) no longer import `@ysa/content` at runtime; they receive serialized labels and hrefs as props and keep only type imports. This keeps `@ysa/content` server-only and the client bundle small.

3. **Launch-facing public UI, tokens only.**
   - Real defaults: `siteUrl` `https://ysa.ai.studio`, `contactEmail` `studioysa9@gmail.com`, LinkedIn `https://www.linkedin.com/in/yosef-ramadan-241264453/`, GitHub `https://github.com/YosefRamadan/`.
   - Social links appear in the contact panel and as a footer column, with localized labels, inline SVG icons from `@ysa/ui`, `target="_blank"`, `rel="noopener noreferrer"` and a visually hidden new-tab note. JSON-LD `ProfessionalService.sameAs` lists the same URLs.
   - Legal routes `/privacy/`, `/terms/`, `/ar/privacy/`, `/ar/terms/` use `Layout.astro` without the boot/experience layer, a static header with language switch, existing tokens/typography, RTL support and no-JS readability.
   - `Layout.astro` accepts `path` and `alternatePath` so canonical, `hreflang`, `x-default`, Open Graph URL and the language switch are correct per page. The sitemap lists home, privacy and terms in both languages with alternates. Footer links expose privacy, terms and the legal label.
   - `CNAME` is generated at build time from the final `siteUrl` hostname, and `apps/web/public/.nojekyll` keeps the `_astro` directory on GitHub Pages.

4. **GitHub Pages publishing, prepared locally.**
   - `.github/workflows/deploy.yml` builds on pushes to `main` and manual `workflow_dispatch`, passes optional repository variables `PUBLIC_SITE_URL` / `PUBLIC_CONTACT_EMAIL` to the build, uploads `apps/web/dist` with `actions/upload-pages-artifact`, and deploys with `actions/deploy-pages` under `pages: write` and `id-token: write`.
   - The owner creates the GitHub repository under `YosefRamadan`, pushes `main`, enables GitHub Pages with **GitHub Actions** as the source, points DNS `ysa.ai.studio` at GitHub Pages and enables HTTPS. Detailed bilingual steps live in `docs/INSTALLATION.md`.
   - `.github/workflows/ci.yml` stays (format, typecheck, lint, unit tests, build, browser smoke suite) and no longer starts an admin server. `apps/admin` and its scripts/tests/ports are removed.

5. **Verification and guards.**
   - Content tests assert real launch defaults (no `.example` placeholders), env-override resolution, bilingual shape parity, legal page structure, Pages CMS-compatible data shapes, and the flagship staying first with its four layers and its launch data free of screenshots/website links (once real optional media is added through Pages CMS, only complete, valid files/URLs are accepted).
   - Project tests cover v4-only parsing, optional field tolerance, complete screenshot pairs, localized lists and layers, website normalization and flagship pinning.
   - `project-images.test.ts` covers dimension parsing for WebP (VP8, VP8L, VP8X), PNG and JPEG plus missing/unsafe paths.
   - Playwright covers the new social/legal/footer UI, real contact email, static assets (`CNAME`, `.nojekyll`), sitemap/legal routes, no-JS legal readability and zero console errors/overflow.
   - `.pages.yml` was checked locally against the Pages CMS configuration schema and normalization, and a save round-trip for all four files was simulated with Pages CMS's own content-transform code (identical output; adding a project with every optional field and four screenshots preserved `version: 4` and normalized image paths). The hosted Pages CMS UI and the GitHub Actions deploy can only be exercised after the owner pushes the repository.

## Consequences

- The owner can edit all bilingual copy, settings, socials, legal pages, flagship and projects from one hosted admin; each save commits to the repository and triggers the normal CI/Pages build.
- No secret or server exists in the repository, and the static site remains fully static with no new runtime dependency or engine.
- Future projects can ship with partial optional fields without breaking the build; the parser ignores incomplete optional data but still requires a valid bilingual title and summary.
- The local admin and its API/tests are gone. `apps/admin/.data/credentials.json` may remain on the owner's disk as an ignored, unused legacy file; it must never be committed.
- Pages CMS and GitHub Pages are external services with their own availability, terms and limits; editing requires a GitHub account with write access, and the site rebuilds in the cloud rather than locally.
- Deleting or renaming a project's ID no longer automatically renames screenshot files; the owner picks images through the media library and keeps IDs stable. The flagship ID is documented as do-not-change so it stays pinned.
- This ADR introduces no new design tokens and keeps all motion/reduced-motion, RTL and no-JS rules intact.

## Alternatives considered

- **Keep the local admin and add copy/legal forms:** rejected — still desktop-only, local-only, password-file based, and duplicates the bilingual content source.
- **Custom hosted admin with a serverless backend and database:** rejected — adds backend infrastructure, secrets, accounts, cost and security surface for a static portfolio.
- **Git-based editors such as Decap/Sveltia with Git Gateway:** rejected — needs an auth gateway or OAuth client secret; Pages CMS offers GitHub login and hosted OAuth with no repository secret.
- **Editing content directly on GitHub or locally in JSON:** kept as a fallback, but not friendly for bilingual fields, media uploads and validating project shapes on a phone.
- **Separate flagship file and project list:** rejected — the flagship shares the same public presentation and benefits from the same editor; a fixed id plus pinned sorting is simpler and keeps one versioned file.
- **Keeping legacy v1–v3 project parsing:** rejected — the site has never launched and the file only holds the flagship; supporting retired admin formats would add dead code and tests. The v4 parser is the single format.
- **Storing screenshot dimensions in JSON:** rejected — dimensions would go stale when an image is replaced and would require manual editing; reading image headers at build time is deterministic and dependency-free.
