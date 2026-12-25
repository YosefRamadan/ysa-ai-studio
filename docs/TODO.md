# TODO

Status legend: `[x]` done · `[ ]` not done · `[~]` partially done / done differently than originally planned.
See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) for the exact scope of every item and [`ROADMAP.md`](./ROADMAP.md) for the phase view. Launch/activation steps for the owner are in [`INSTALLATION.md`](./INSTALLATION.md).

## Sprint 0 — Foundation

- [x] Setup workspace — npm workspaces, strict TypeScript, ESLint 10 flat config, Prettier, Vitest, `check` / `verify` scripts.
- [x] Setup architecture — `Kernel` + DAG resolver, `EventBus`, explicit DI from one composition root (ADR-0001), `Platform` ports and headless/test adapters.
- [x] Setup design tokens — typed token SSOT, Obsidian + Slate themes, generated CSS variables, contrast tests (ADR-0004).
- [x] Theme Engine — preference resolution, persistence, cross-tab sync, OS accessibility observation, pre-paint boot script.
- [x] Motion Engine — single rAF loop, tween/spring/timeline, priority, delta clamp, degradation, reduced-motion policy. *(Not the full RFC-006 metrics/scheduler subsystem.)*
- [x] Cursor Engine — spring ring + dot, magnetic field, hover/pressed states, semantic roles, disablement rules.
- [x] Scene Engine — strict `BaseScene` lifecycle, `SceneEngine`, reduced-motion static frame, raw-WebGL2 helpers, "Signal Horizon" hero scene.
- [ ] Sound Engine — **deferred**; no package or stub exists. Add only when an experience calls for it.
- [ ] Particle Engine — **deferred**; no package or stub exists. The hero's procedural dust is part of the shader, not an engine.

## Sprint 1 — Landing Scene

- [x] Landing Scene — implemented as a static Astro hero with the procedural WebGL2 "Signal Horizon" scene, CSS fallback artwork, theme-reactive palette, RTL mirroring, pointer parallax and reduced-motion static frame (ADR-0003). *No separate `HeroDiagnostics` / `HeroGrid` / `HeroLight` / `HeroParticles` components.*

## Sprint 2 — Identity Scene

- [~] Identity Scene — the content is implemented and live as the static "Studio" section (`#studio`) in `HomePage.astro`: lead, paragraphs, four principles, six capabilities, platform note. *Not a scroll-driven scene or a separate React module.*

## Sprint 3 — Projects Scene

- [~] Projects Scene — implemented as the static "Work" section (`#work`): flagship case study (this platform), any owner-added projects in display order after it (with desktop + mobile light/dark screenshot showcase and an optional localized website link) + open-slot card. *Projects are edited through hosted Pages CMS (`projects.json` version 4, ADR-0009) or directly in JSON; no per-project scroll scenes yet.*

## Sprint 4 — Contact Scene

- [~] Contact Scene — implemented as the static "Contact" section (`#contact`): localized `mailto:` CTA using the real email (`studioysa9@gmail.com`), copy-email island with live status, direct email and the real social links (LinkedIn, GitHub). *No form/backend by design; no scroll scene.*

## Cross-cutting (added during implementation)

- [x] Bilingual English/Arabic with real RTL, locale routes `/` and `/ar/`, `hreflang`, sitemap, robots.
- [x] Static-first architecture: four selective React islands sharing one lazily booted runtime on the home pages (ADR-0002); legal pages ship no islands; full content without JavaScript.
- [x] Accessible mobile drawer (focus trap, Escape, scroll lock, focus restore) and reduced-motion support throughout.
- [x] Boot overlay driven by real kernel progress, first visit per session, timeout and error fallbacks; studio ident built from `BRAND_GEOMETRY`, hero canvas fading in over the static fallback once the scene is registered.
- [x] Generated Open Graph image, icon and web manifest.
- [x] Visual & motion upgrade (post-v1, existing engines/tokens only): reveal transition fix; unified button feedback (lift → press compression → graduated `--ysa-glow-accent-strong`); slower breathing hero atmosphere, layered fog/bloom, heavier pointer parallax and RTL-mirrored shader coordinates; masked blur-to-focus hero title (Arabic unclipped); cursor roles `cta` / `link` / `interactive` / `text` with hover-only zones; generative flagship `CaseStudyVisual` with four scroll-revealed layers; studio light sweep/rule; contact finale with light point, copy states and email underline sweep; RTL arrow mirroring; studio-ident boot overlay and pinned reading-progress line.
- [x] Wire `visibilitychange` → `Kernel.suspend()/resume()` in the web bootstrap — `bindVisibilitySuspension` (unit + Playwright coverage); `SceneEngine.register` brings up scenes registered while suspended.
- [x] Light/dark screenshots per platform, optional website link, highlights/stack/layers (ADR-0007, ADR-0008, finalised in the unified v4 project model in ADR-0009): four captures per project, theme-switched `ProjectShowcase.astro`, localized "Visit website" button with `rel="noopener noreferrer"` and hidden new-tab note, build-time image dimension reading.
- [x] Real launch content (2026-12-25, ADR-0009): domain `https://ysa.ai.studio`, email `studioysa9@gmail.com`, LinkedIn and GitHub profiles in `settings.json` / `SITE_CONFIG`; env overrides `PUBLIC_SITE_URL` / `PUBLIC_CONTACT_EMAIL`; no `.example` placeholders (guard tests).
- [x] Bilingual privacy policy and terms pages at `/privacy/`, `/terms/`, `/ar/privacy/`, `/ar/terms/` (static, no islands), editable from Pages CMS (`legal.json`), footer legal links, contact `mailto:` built from settings.
- [x] Social links in the contact panel and footer (4-column desktop footer → 2 → 1 columns), social icons, localized hidden new-tab notes.
- [x] Hosted admin — Pages CMS (2026-12-25, ADR-0009 supersedes ADR-0005): retired the local `apps/admin` app and its scripts/tests; added root `.pages.yml` for Site settings, Site copy (EN/AR), Legal pages (EN/AR), Projects (v4, EN/AR) and the `work` media library (WebP/PNG/JPG/JPEG ≤ 8 MB, safe rename) plus a **Deploy site** action mapped to `deploy.yml`. Validated locally against the Pages CMS schema/normalizer and a simulated save round-trip with Pages CMS's own transform code.
- [x] GitHub Pages preparation (local only): `.github/workflows/deploy.yml` (build + upload `apps/web/dist` incl. `.nojekyll` + deploy), updated `.github/workflows/ci.yml` actions, `CNAME` endpoint from the resolved site URL, `apps/web/public/.nojekyll`, six-URL sitemap with alternates. **Not executed on GitHub yet.**
- [x] Launch documentation: bilingual EN/AR `docs/INSTALLATION.md`, refreshed `README.md`, `docs/CONTENT_GUIDE.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/ROADMAP.md`, `docs/TODO.md`, ADR-0009 and ADR index.
- [x] Automated Playwright browser smoke suite — `tests/e2e/*.spec.ts` (18 tests: public EN/AR desktop + Pixel 7 mobile, boot ident, theme toggle and persistence, reduced motion, no-JS home + legal pages, visibility suspension, social/legal links, footer grid breakpoints, static legal pages, sitemap/robots/CNAME/.nojekyll/admin/placeholder isolation), `npm run test:e2e`, ADR-0006.
- [~] Record a real-GPU frame-rate / Lighthouse trace — real-GPU rAF trace recorded on 2026-12-24 (headless Chrome 159, AMD Radeon R7 360 via ANGLE D3D11, 1440×900): idle hero 60 fps, hero + cursor 60 fps, 0 frames > 25 ms; scroll-to-work showed repeatable outliers (up to ~450 ms) still to profile; **Lighthouse not run**; not re-measured after the launch content edits.
- [~] CI pipeline running `npm run verify` — `.github/workflows/ci.yml` updated for launch (Node 24: format check + verify + separate Playwright job, `actions/checkout@v7`, `actions/setup-node@v7`); **not yet executed** because the workspace is not a git repository and has no remote.
- [ ] Owner activation: create the GitHub repository under `YosefRamadan`, push `main`, confirm both CI jobs pass on GitHub, set Settings → Pages → Source = GitHub Actions, custom domain `ysa.ai.studio`, DNS `CNAME ysa → YosefRamadan.github.io`, enable Enforce HTTPS, connect Pages CMS and test one edit + the **Deploy site** action. See `INSTALLATION.md`.
- [ ] Post-deploy live check: open all six routes + `sitemap.xml` + `robots.txt` + `CNAME` + a 404 path on `https://ysa.ai.studio`.
- [ ] Add real case studies through Pages CMS once available (none supplied at launch). The flagship keeps its generative platform map until all four real screenshots are uploaded; add a real website URL only if one exists.
- [ ] Profile the scroll-to-work frame outliers from the real-GPU trace and fix them if they come from page code rather than headless rasterisation.
- [ ] Run a Lighthouse audit on the built site (only rAF/long-task/LCP/CLS/paint timings were measured so far).
- [ ] Optional hardening: visual-regression and accessibility-tree checks; live smoke check of a Pages CMS save → commit → deploy cycle once the repository exists.
- [ ] Have the legal pages reviewed if the site's data practices or host change (for example analytics, a contact form or a different host).
- [ ] Keep `apps/admin/.data/credentials.json` (ignored legacy file) out of Git/uploads; delete it manually if it is no longer wanted on disk.
