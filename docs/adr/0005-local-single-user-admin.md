# ADR-0005 — Local single-user admin for portfolio projects

- **Status:** Superseded by [ADR-0009](./0009-pages-cms-and-launch-content.md) — the local admin app is retired in favour of hosted Pages CMS, a unified content model and GitHub Pages deployment.
- **Date:** 2026-12-24
- **Amended by:** [ADR-0007](./0007-light-and-dark-screenshots.md) — stored projects carry a light and a dark capture per platform; [ADR-0008](./0008-project-website-link.md) — projects may also carry an optional website URL (`projects.json` version 3, with versions 1 and 2 still readable). Points 4 and 6 below describe the original single-screenshot flow. ADR-0009 removes this app and replaces the project schema with version 4.

## Context

The public site is a fully static Astro build (`apps/web/dist`) with no server runtime, database, external API or secrets. The owner needs a hidden admin page — no link anywhere in the public UI — where a single user signs in with a username and password and adds projects. Each project has a title, a description in English and Arabic, a desktop screenshot, a mobile screenshot, a current status and the client it was made for. The existing `YSA STUDIO Platform` project must stay pinned first, unchanged.

Client-side authentication inside the static site cannot be secure: any password or hash shipped to the browser is public, and any project data submitted from a static page would only live in that browser. A hosted backend (database + storage + accounts) would add an external service, dependency and monthly cost, and contradicts the static-first architecture.

## Decision

Add a **separate local admin app** in `apps/admin`:

1. **Not part of the public build.** The admin page is served by a small Node HTTP server (`apps/admin/src/main.ts`, built-ins only, run through the existing `tsx` dev dependency) bound to `127.0.0.1:4310` by default. Nothing under `apps/admin` is emitted into `apps/web/dist`, sitemap or robots; responses carry `X-Robots-Tag: noindex, nofollow` and a strict CSP. There is no link to it in the public UI.
2. **Single-user credentials.** Passwords are stored as scrypt hashes (`scrypt$N$r$p$salt$hash`) in a gitignored local file `apps/admin/.data/credentials.json`, created by `npm run admin:setup` (or supplied through `ADMIN_USERNAME` + `ADMIN_PASSWORD_HASH` / `ADMIN_PASSWORD`). Sessions are random HttpOnly, SameSite=Strict cookies held in memory with a 12 h TTL (`ADMIN_COOKIE_SECURE=1` adds `Secure` for HTTPS). Failed logins are rate-limited (5 attempts / 10 min per client) and compared in constant time. Mutating requests require the `X-Requested-With: ysa-admin` header and a matching `Origin` host when one is sent (CSRF guard on top of SameSite).
3. **Projects live in tracked data, not in the admin server.** Added projects are persisted to `packages/content/data/projects.json` (typed, validated, written atomically). `@ysa/content` exposes `getProjects(locale)`, which keeps the flagship from the locale files pinned first and appends stored projects (newest first) mapped to the existing `ProjectContent` shape with localized status labels and alt text. The flagship can never be edited or deleted through the admin API.
4. **Screenshots are static assets under `apps/web/public/work/`.** The admin page resizes and re-encodes the selected desktop (max width 1600 px) and mobile (max width 720 px) images to WebP in the browser via canvas (progressively stepping down so screenshot text stays sharp), then sends them with the JSON payload. The server independently validates the data URL, magic bytes, dimensions (200–4096 px) and size (≤ 8 MiB) and writes `<id>-desktop-<8hex>.<webp|png|jpg>` / `<id>-mobile-<8hex>.<webp|png|jpg>` (WebP from modern browsers; PNG/JPEG fallback if a browser cannot encode WebP). Replaced and deleted screenshots are removed from disk after the data file no longer references them. No image-processing dependency is added.
5. **The admin retriggers the static build.** After a create, update, delete or explicit rebuild the server runs `npm run build` at the repository root (serialized, 240 s timeout) and reports the result to the UI. `ADMIN_AUTO_BUILD=0` disables automatic builds; `npm run dev` also picks the data change up directly. Deploying the refreshed `dist` to a host remains the same static deployment step as before.
6. **Public presentation reuses existing tokens.** Added projects render through a new `ProjectShowcase.astro` (desktop frame + phone frame, both static `<img>` elements with real `width`/`height` and localized alt text) inside the existing project card; the flagship keeps its generative `CaseStudyVisual` untouched. No new engine, runtime dependency or design token is introduced; the admin stylesheet consumes the generated token CSS.

## Consequences

- Works with any static host; no database, external account, API key or new npm dependency. If the admin UI is ever hosted remotely, it must run behind HTTPS (set `ADMIN_COOKIE_SECURE=1`) and ideally a private network.
- Adding projects requires running the admin server on the owner's machine (`npm run admin`), which writes files in the repository and rebuilds the static output. A hosted, multi-device admin would require a real backend and is deliberately out of scope.
- The admin is hidden from the public UI and search engines, not "security through obscurity": the protection is the local-only default bind, scrypt credentials, HttpOnly session cookies, rate limiting and CSRF guard.
- `packages/content/data/projects.json` becomes owner-managed data; it is tracked in the repository so projects survive clones and deploys. Uploaded screenshots are tracked under `apps/web/public/work/`.
- The admin client is plain HTML/CSS/ES modules with DOM APIs only (`textContent`, no user-data `innerHTML`), so no framework or build step is added to it.

## Alternatives considered

- **Client-side login inside the Astro site:** rejected — credentials and data would be public or browser-local only.
- **Hosted backend (Supabase/Firebase/custom API + object storage):** rejected for now — new dependency, accounts and operational surface; unnecessary while the site is undeployed and static.
- **Editing TypeScript locale files automatically:** rejected — fragile code generation and translation handling; a dedicated validated JSON data file keeps content authoring separate from logic.
- **Storing images on the admin server:** rejected — screenshots must ship with the static site; `apps/web/public/work/` keeps them on the same origin as the page with zero runtime fetching.
