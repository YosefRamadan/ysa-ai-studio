# YSA STUDIO

A bilingual (English / Arabic) cinematic portfolio built as a small, documented platform: framework-agnostic runtime engines in TypeScript strict mode, a static Astro shell, selective React islands and a procedural WebGL2 hero.

English is the default locale at `/`; Arabic with real RTL layout, typography and motion is at `/ar/`.

> **Status:** launch-ready locally. The site has real contact, domain, social and legal content, a hosted Pages CMS configuration and a GitHub Pages workflow. The workspace is not a Git repository yet, so the repository has not been pushed or deployed and the hosted CMS/Actions steps are waiting for the owner (see [`docs/INSTALLATION.md`](docs/INSTALLATION.md)). What is implemented, deferred and verified is recorded in [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md).

---

## Highlights

- **Static-first, resilient:** every page is pre-rendered HTML with full content. Without JavaScript the site is readable and navigable; the boot overlay stays hidden and nothing is hidden by reveal animations. Four `client:load` islands add runtime behaviour on the home pages only; legal pages ship no islands.
- **Shared runtime:** `@ysa/kernel` boots the engines once per document in dependency order, behind a small boot overlay that reports real engine progress (first visit per browser session). A hidden tab suspends the kernel (Motion/Scene/Cursor/Interaction pause and release their frame loops) and returning to the tab resumes it.
- **Theme system:** two token-derived themes — Obsidian Cinema (dark, default) and Slate Light — switched through CSS custom properties by the Theme Engine, persisted and synced across tabs, applied before first paint. Contrast is enforced by unit tests.
- **Motion and cursor:** one Motion Engine rAF loop drives cursor physics and the hero scene; the Cursor Engine adds a spring ring, dot and magnetic targets only on fine pointers without reduced-motion; everything degrades gracefully under `prefers-reduced-motion`.
- **Procedural hero:** a single fullscreen fragment shader ("Signal Horizon") — gradient horizon, light source, perspective grid, fog, dust, grain, vignette — tinted from theme tokens, mirrored for RTL, with a static CSS fallback artwork. No three.js dependency.
- **Bilingual and accessible:** content in `@ysa/content` (`en`, `ar`) comes from editable JSON; `<html lang dir>`, logical CSS properties, Arabic font stacks, skip link, focus-trapped mobile drawer, `aria-live` copy feedback, reduced-motion support, and bilingual privacy/terms pages at `/privacy/`, `/terms/`, `/ar/privacy/`, `/ar/terms/`.
- **Real content only:** one honest flagship case study (this platform), any projects the owner adds, and an open slot; no invented clients, testimonials or metrics.
- **Hosted admin — Pages CMS:** `.pages.yml` at the repository root configures [Pages CMS](https://app.pagescms.org) (free, hosted, GitHub login) for **Site settings**, **Site copy** (English + Arabic), **Legal pages**, **Projects** (including the flagship and all future projects) and the **Project screenshots** media library. Every save commits the updated JSON/media to the repository; GitHub Actions rebuilds and deploys. No local admin app, database, token or secret lives in this repository (ADR-0009 supersedes ADR-0005).
- **Launch details built in:** real defaults live in `packages/content/data/settings.json` — `https://ysa.ai.studio`, `studioysa9@gmail.com`, LinkedIn and GitHub. Social links appear in the contact panel and footer; the footer adds privacy/terms links. `PUBLIC_SITE_URL` and `PUBLIC_CONTACT_EMAIL` can override the URL/email at build time.
- **SEO and GitHub Pages ready:** canonical + `hreflang` + `x-default`, Open Graph/Twitter meta with a generated 1200×630 image, JSON-LD `sameAs`, `sitemap.xml` (home + legal pages in both languages), `robots.txt`, favicon, web manifest, a build-generated `CNAME`, `.nojekyll`, and `.github/workflows/deploy.yml` for GitHub Pages.

---

## Requirements

- Node.js `>=22.23.4` (developed and verified on Node 24.18.0 with npm 11.16.0).
- npm (the repository uses npm workspaces and a lockfile). On Windows PowerShell, npm may be blocked by execution policy; use `cmd /c "npm.cmd <script>"` instead.
- Google Chrome installed locally for the browser smoke suite (`npm run test:e2e`). Playwright is a devDependency only; no browser binaries are downloaded.
- A GitHub account/repository (`YosefRamadan`) and a Pages CMS account for hosted editing and GitHub Pages deployment. See [`docs/INSTALLATION.md`](docs/INSTALLATION.md).

## Quick start

```bash
npm ci
npm run dev        # regenerate tokens, start Astro dev server
npm run build      # regenerate tokens, build static site into apps/web/dist
npm run preview    # serve the built site
npm run verify     # tokens + typecheck + lint + unit tests + production build
```

## Scripts

| Command                           | What it does                                                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | Regenerate tokens, then start the Astro dev server (`apps/web`).                                                                    |
| `npm run build`                   | Regenerate tokens, then build the static site into `apps/web/dist`.                                                                 |
| `npm run preview`                 | Serve the built `apps/web/dist`.                                                                                                    |
| `npm run tokens:css`              | Generate `apps/web/src/styles/tokens.generated.css`, `public/icons/icon.svg` and `public/site.webmanifest` from TypeScript sources. |
| `npm run og:image`                | Regenerate `apps/web/public/og/og-default.png` from the brand geometry.                                                             |
| `npm test` / `npm run test:watch` | Run Vitest (Node + happy-dom).                                                                                                      |
| `npm run test:e2e`                | Build the static site, then run the Playwright browser smoke suite (18 tests) in installed Google Chrome; ADR-0006.                 |
| `npm run typecheck`               | Root `tsc --noEmit` (strict) + `astro check`.                                                                                       |
| `npm run lint`                    | ESLint 10 flat config (`typescript-eslint`, `react-hooks`).                                                                         |
| `npm run format` / `format:check` | Prettier.                                                                                                                           |
| `npm run check`                   | tokens + typecheck + lint + tests.                                                                                                  |
| `npm run verify`                  | `check` + production build.                                                                                                         |

## Repository layout

```
apps/web/                Astro app: pages (home, 404, legal EN/AR), layout, islands, hero scene, global CSS, public assets
apps/admin/.data/        Ignored legacy folder from the retired local admin; not part of the workspace or build
packages/
  platform/              Host adapter ports + browser, headless and test-harness implementations
  event-engine/          EventBus (priority dispatch, wildcards, namespaces, history, diagnostics)
  kernel/                Engine registry: DAG boot, lifecycle, timeouts, failure isolation, suspend/resume
  state-engine/          Namespaced stores with immutable snapshots
  theme-engine/          Token schema + themes, CSS renderer, contrast utilities, ThemeEngine, boot script
  design-engine/         Brand geometry and manifest
  motion-engine/         Single rAF loop, tween/spring/timeline, priority, reduced-motion policy
  interaction-engine/    Normalised pointer input, tap recognizer
  cursor-engine/         Spring ring + dot, magnetic field, disablement rules
  scene-engine/          BaseScene lifecycle, SceneEngine, raw-WebGL2 helpers
  content/               Types, JSON data (settings, site copy, legal pages, projects v4), parsers, SITE_CONFIG, locale helpers
  react-integration/     Composition root, RuntimeProvider, hooks, app stores, EngineBoundary, CursorLayer
  ui/                    Token-driven accessible primitives and inline SVG icons
scripts/                 Token/CSS/icon/manifest generator, Open Graph image generator
docs/                    Architecture, RFCs, ADRs, content guide, installation guide, implementation status
tests/                   Cross-package integration tests; tests/e2e/ holds the Playwright browser smoke specs
.pages.yml               Hosted Pages CMS configuration (content forms + media library + "Deploy site" action)
.github/workflows/       ci.yml (format + verify + browser suite) and deploy.yml (GitHub Pages on push to main)
```

## Architecture at a glance

```
              ┌─────────────── apps/web (Astro static shell + 4 React islands) ───────────────┐
              │  NavIsland    HeroSceneCanvas    ContactActions    ExperienceLayer             │
              └───────────────────────────────┬───────────────────────────────────────────────┘
                                              │ ensureRuntime() (one lazy boot per document)
                                   @ysa/react-integration  (RuntimeProvider, hooks, stores)
                                              │
                                        @ysa/kernel  ── EventBus (@ysa/event-engine)
                                              │  topological boot
     state ── theme ── motion ── cursor ── interaction ── scene        (each an @ysa/* package)
                                              │
                                        @ysa/platform   (browser / headless / test adapters)
```

Key decisions are recorded as ADRs in [`docs/adr/`](docs/adr/README.md):

| ADR                                                              | Decision                                                                                                               |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [0001](docs/adr/0001-explicit-dependency-injection.md)           | Explicit dependency injection through one composition root (no global singletons)                                      |
| [0002](docs/adr/0002-static-shell-react-islands-lazy-runtime.md) | Static Astro shell, selective React islands, one lazy runtime                                                          |
| [0003](docs/adr/0003-raw-webgl2-hero.md)                         | Raw WebGL2 for the hero scene instead of three.js                                                                      |
| [0004](docs/adr/0004-css-design-token-pipeline.md)               | TypeScript tokens → generated CSS custom properties                                                                    |
| [0005](docs/adr/0005-local-single-user-admin.md)                 | Local single-user admin (**superseded by ADR-0009**)                                                                   |
| [0006](docs/adr/0006-automated-browser-smoke-suite.md)           | Automated browser smoke suite (Playwright + installed Chrome) and CI workflow (**admin parts superseded by ADR-0009**) |
| [0007](docs/adr/0007-light-and-dark-screenshots.md)              | Light and dark screenshots per platform (**data model superseded in part by ADR-0009**)                                |
| [0008](docs/adr/0008-project-website-link.md)                    | Optional project website link (**data model superseded in part by ADR-0009**)                                          |
| [0009](docs/adr/0009-pages-cms-and-launch-content.md)            | Hosted admin (Pages CMS), unified launch content model and GitHub Pages deployment                                     |

## Editing content

All editable content is JSON in `packages/content/data/`:

- `settings.json` — public site URL, contact email and social links.
- `site.json` — all page copy, stored as `{ en, ar }`.
- `legal.json` — privacy policy and terms of use, stored as `{ en, ar }`.
- `projects.json` — version 4 project list (the flagship `ysa-studio-platform` is pinned first; add future projects here).

The recommended way to edit is **Pages CMS** after the repository is on GitHub: sign in at [app.pagescms.org](https://app.pagescms.org), open the repository, edit the forms and pick screenshots from the `work` media library (WebP/PNG/JPG/JPEG up to 8 MB; uploads are renamed to lowercase URL-safe names). Saving commits to `main`, GitHub Actions rebuilds/deploys automatically, and the **Deploy site** action redeploys on demand. You can also edit the JSON files locally or on GitHub directly.

The flagship's generative platform map stays in place while it has no screenshots; uploading all four screenshots (desktop/mobile × light/dark) switches that project to the screenshot showcase. Optional fields such as highlights, stack, layers and website must be complete in both languages to appear. Rules, limits and troubleshooting are in [`docs/CONTENT_GUIDE.md`](docs/CONTENT_GUIDE.md) and [`docs/INSTALLATION.md`](docs/INSTALLATION.md).

The real defaults are `https://ysa.ai.studio`, `studioysa9@gmail.com`, LinkedIn `https://www.linkedin.com/in/yosef-ramadan-241264453/` and GitHub `https://github.com/YosefRamadan/`. To override the URL or email for a build without editing content, set `PUBLIC_SITE_URL` / `PUBLIC_CONTACT_EMAIL`; blank values fall back to `settings.json`, invalid values fail the build.

## Deployment

`.github/workflows/deploy.yml` builds the site on every push to `main` and publishes `apps/web/dist` to GitHub Pages. After the owner creates the GitHub repository under `YosefRamadan`, pushes `main`, sets **Settings → Pages → Source** to **GitHub Actions**, configures the custom domain `ysa.ai.studio` and points DNS `CNAME ysa → YosefRamadan.github.io` (then enables **Enforce HTTPS**), the site is live at `https://ysa.ai.studio`. Step-by-step English and Arabic instructions are in [`docs/INSTALLATION.md`](docs/INSTALLATION.md).

- Build output: English `/`, Arabic `/ar/`, legal pages `/privacy/`, `/terms/`, `/ar/privacy/`, `/ar/terms/`, `404.html`, `sitemap.xml`, `robots.txt`, `CNAME` (host derived from the final site URL), `.nojekyll`, OG image, icon, manifest, hashed assets and any `work/` screenshots.
- Build environment variables (optional, normally set as repository Variables): `PUBLIC_CONTACT_EMAIL`, `PUBLIC_SITE_URL`.
- No server runtime, database or external API is needed on the host. Uploads in `apps/web/public/work/` are copied into `dist/work/`, so `apps/web/dist` is self-contained. Configure any other static host to serve `404.html` for unknown paths and keep `.nojekyll`/`CNAME` intact.
- Pages CMS and GitHub Pages are external services; the repository holds no credentials or secrets. Never commit `.env` files or the ignored legacy `apps/admin/.data/` folder.

## Accessibility and performance notes

- Every interactive element is a native link/button; the custom cursor never replaces the native cursor on touch or reduced-motion, and the native cursor is only hidden while the custom cursor is active under a fine pointer.
- `prefers-reduced-motion: reduce`: boot overlay skipped, reveals never hide content, cursor disabled, hero renders one static frame, CSS transitions removed.
- Mobile drawer traps focus, closes on Escape, locks body scroll, restores focus to the menu button and closes automatically above the breakpoint.
- Fonts are self-hosted (`@fontsource`), the hero caps device pixel ratio at 2, the single rAF loop stops when idle, hidden tabs suspend the kernel and resume on return, and the hero pauses when scrolled out of view.
- Real-GPU trace (headless Chrome 159, AMD Radeon R7 360 via ANGLE D3D11, 1440×900): idle hero and hero + cursor held 60 fps with 0 frames over 25 ms; scroll-to-work showed repeatable slow frames (up to ~450 ms) tracked in `docs/TODO.md`; full numbers and caveats are in `docs/IMPLEMENTATION_STATUS.md` §4. Lighthouse has not been run.

## Known limitations

See [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) for the full, honest list: Sound and Particle engines are not built; several RFC capabilities are deliberately deferred; some sections are static rather than scroll-driven scenes; the hosted Pages CMS UI, GitHub Actions workflows and GitHub Pages deploy have been prepared and validated locally but not executed yet because the workspace is not a Git repository/pushed; the flagship still uses its generative platform map (no real screenshots supplied at launch); Lighthouse and visual-regression/accessibility-tree automation are not configured.

## Documentation map

- [`docs/INSTALLATION.md`](docs/INSTALLATION.md) — bilingual (English / Arabic) launch guide: local setup, Pages CMS editing, GitHub Pages, DNS, troubleshooting.
- [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) — what exists, what was verified, what is deferred.
- [`docs/CONTENT_GUIDE.md`](docs/CONTENT_GUIDE.md) — editing settings, copy, legal pages and projects; guard tests.
- [`docs/adr/`](docs/adr/README.md) — architectural decision records.
- [`docs/TODO.md`](docs/TODO.md) and [`docs/ROADMAP.md`](docs/ROADMAP.md) — task and phase status.
- [`docs/SYSTEM_ARCHITECTURE_OVERVIEW.md`](docs/SYSTEM_ARCHITECTURE_OVERVIEW.md), [`docs/DESIGN_LANGUAGE_BIBLE.md`](docs/DESIGN_LANGUAGE_BIBLE.md), [`docs/PROJECT_RULES.md`](docs/PROJECT_RULES.md) — vision and rules.
- `docs/RFC-001…015` — engine and feature RFCs, each with an implementation note at the top.
