# Content Guide

How to change the words, legal pages, contact details, domain, social links and projects on the site. All editable content lives as validated JSON in `@ysa/content`; no strings are hard-coded in Astro templates or React islands.

---

## 1. Where the content lives

| File | Purpose |
| --- | --- |
| `packages/content/data/settings.json` | Site URL, contact email and ordered social links (shared across languages). |
| `packages/content/data/site.json` | English and Arabic site copy as `{ "en": {…}, "ar": {…} }`: meta, nav, boot, hero, studio, work labels, contact, footer, 404 (without legal pages or projects). |
| `packages/content/data/legal.json` | English and Arabic privacy policy and terms of use as `{ "en": { "privacy": …, "terms": … }, "ar": {…} }`. |
| `packages/content/data/projects.json` | Projects, version 4: `{ "version": 4, "projects": [ … ] }`, including the pinned flagship `ysa-studio-platform`. |
| `.pages.yml` (repository root) | Hosted Pages CMS configuration: forms for all four files, the `work` media library and the **Deploy site** action. |
| `packages/content/src/types.ts` | TypeScript contracts for settings, copy, legal pages, projects and locales. |
| `packages/content/src/settings.ts` | Strict settings parser/normalizers; `config.ts` builds frozen `SITE_CONFIG` (`name`, `shortName`, `siteUrl`, `contactEmail`, `socials`) and throws if settings are invalid. |
| `packages/content/src/site.ts` | Strict parsers for `site.json` and `legal.json`; throws `Invalid site content at …` with the exact field path. |
| `packages/content/src/projects.ts` | Tolerant version 4 parser, limits and builders; `FLAGSHIP_PROJECT_ID = 'ysa-studio-platform'` pinned first. |
| `packages/content/src/index.ts` | `getContent(locale)`, `getProjects(locale)`, `getLocaleMeta()`, `otherLocale()`, `buildMailto()`, `localeHashHref()`, constants and re-exports. |
| `packages/content/src/content.test.ts`, `projects.test.ts`, `settings.test.ts` | Content, project and settings guard tests. |
| `apps/web/src/lib/site.ts`, `project-images.ts` (+ tests) | Build-time env overrides, canonical/legal/mailto helpers, and image dimension reading from `apps/web/public/work/`. |

Pages read content at build time; the HTML is static. In production, saving in Pages CMS commits the JSON/media change and GitHub Actions rebuilds and redeploys the site. Locally, run `npm run build` (or `npm run dev` for a live preview).

### Rules of the house

- **No filler.** No Lorem Ipsum, `TODO`/`TBD`/`xxx`, empty strings, or the word "placeholder". Content tests fail if any appear in the copy.
- **No invented facts.** Only list work that is real and that you can show or link to. Do not add client names, testimonials, percentages, "N+ years" or "trusted by N clients" — the tests reject those patterns and the studio's positioning depends on the claim being true.
- **Both languages, same shape.** English and Arabic must keep identical structure: same keys, same array lengths, same section/project ids, same hrefs and years. Translate the meaning, not word for word.
- **Arabic copy must really be Arabic.** Arabic headlines, legal headings/paragraphs, flagship title/summary/layers and navigation labels are checked against Arabic script; key body strings must differ from English.

---

## 2. Site settings: URL, email, social links

`packages/content/data/settings.json` ships with the real launch values:

```json
{
  "siteUrl": "https://ysa.ai.studio",
  "contactEmail": "studioysa9@gmail.com",
  "socials": [
    {
      "platform": "linkedin",
      "label": "LinkedIn",
      "href": "https://www.linkedin.com/in/yosef-ramadan-241264453/"
    },
    { "platform": "github", "label": "GitHub", "href": "https://github.com/YosefRamadan/" }
  ]
}
```

Edit it in **Pages CMS → Site settings** (or directly in JSON). Validation rules:

- `siteUrl` — absolute `http://` or `https://` URL, no credentials, query or hash; trailing slashes are stripped. It feeds canonical links, `hreflang`, Open Graph URL, JSON-LD, sitemap, robots and the generated `CNAME` host.
- `contactEmail` — valid email, up to 254 characters. It feeds every email button/link, the copy-email island, the legal page contact button and JSON-LD `email`.
- `socials` — ordered list; each item needs a known `platform` (`linkedin`, `github`, `x`, `instagram`, `youtube`, `website`), a visible `label` (≤ 60 characters) and an absolute `http(s)` `href` (≤ 2048 characters). Links open in a new tab with `rel="noopener noreferrer"` and a localized hidden new-tab note. They appear in the Contact panel, the footer and JSON-LD `sameAs`. An empty list hides the social blocks; an entry with an unknown platform or invalid URL fails the whole settings parse.

If settings are invalid, `SITE_CONFIG` throws at build:
`Invalid packages/content/data/settings.json: siteUrl and contactEmail must be valid, and every social link needs a known platform, a label and an http(s) href.`

### Build-time overrides

`apps/web/src/lib/site.ts` reads two optional environment variables at build time:

| Variable | Overrides | Behavior |
| --- | --- | --- |
| `PUBLIC_SITE_URL` | `siteUrl` | Missing/blank → `settings.json`. Valid value is normalized (trailing slash stripped). Invalid value throws `Invalid PUBLIC_SITE_URL …`. |
| `PUBLIC_CONTACT_EMAIL` | `contactEmail` | Missing/blank → `settings.json`. Invalid value throws `Invalid PUBLIC_CONTACT_EMAIL …`. |

Set them locally in `apps/web/.env` or the shell, or as GitHub repository **Variables** for the deploy workflow. The manifest (`public/site.webmanifest`) uses `SITE_CONFIG.name` / `shortName` and is regenerated by `npm run tokens:css`.

---

## 3. Editing copy and legal pages

Use **Pages CMS → Site copy** and **Pages CMS → Legal pages**: both files are root-localized (`{ en, ar }`), and every child field is edited once per language. If you edit JSON directly, keep the `{ "en": …, "ar": … }` wrapper.

### 3.1 Site copy (`site.json`)

Every section (`meta`, `nav`, `boot`, `hero`, `studio`, `work`, `contact`, `footer`, `notFound`) is required in both languages. Structural rules enforced by the parser and tests:

- `nav.sections`: non-empty list of unique items from `studio`, `work`, `contact`; the current content tests expect all three section links in the same order in both languages. Labels can change; ids couple to `#studio`, `#work`, `#contact` on the page.
- `hero.primaryCta.href`, `hero.secondaryCta.href` and `work.openSlot.cta.href` point to existing section anchors (`#studio`, `#work`, `#contact`).
- Lists that must contain at least one item: `hero.capabilities`, `studio.paragraphs`, `studio.principles`, `studio.capabilities`, legal page sections/paragraphs.
- `work.statusLabels` must contain `live`, `in-progress`, `concept`, `archived`; these are the fallback badges for projects without their own `statusLabel`.
- `work.labels` holds the case-study labels: flagship, year, status, highlights, stack, visual/visualLabel (generative map heading and accessible description), forWhom, desktopView, mobileView, lightMode, darkMode, visitSite, newTab.
- `contact.emailSubject` / `contact.emailBody` pre-fill the localized `mailto:` link; line breaks in `emailBody` are kept.
- `footer` holds the tagline, note, column headings, rights, back-to-top, language label, `socialLabel`, `legalLabel`, `privacy` and `terms` link texts. The new fields used by the launch footer are `contact.socialLabel`, `footer.socialLabel`, `footer.legalLabel`, `footer.privacy` and `footer.terms`.
- `notFound.switchLocaleHref` must be `/ar/` on the English page and `/` on the Arabic page. `nav.language.switchTo` is written in the target language (`العربية` on the English page, `English` on the Arabic page).
- `notFound.metaTitle` / `meta.title` drive page titles; keep titles concise and descriptions around 150–160 characters.

### 3.2 Legal pages (`legal.json`)

Each language has `privacy` and `terms`, and each page has: `metaTitle`, `eyebrow`, `title`, `lead`, `lastUpdatedLabel`, `lastUpdated`, `sections` (each `{ heading, paragraphs }`), `contactTitle`, `contactText`, `contactCta` and `backHome`.

- **Do not hard-code an email address** in legal copy; the tests reject `@` there. The contact button builds its `mailto:` from `contactEmail` in **Site settings**.
- Keep at least **3 sections** per page; each paragraph should be a full sentence (tests require > 20 characters). Paragraph counts must match between English and Arabic.
- Keep legal wording general and plain-language: do not invent a legal entity, registered office, street address or jurisdiction. The guard rejects `LLC`, `Ltd.`, `Inc.`, `registered office` and `street address`.
- The guard expects the legal pages to mention **GitHub Pages** (hosting disclosure) in each language. Keep the hosting paragraph accurate if you change hosting.
- Arabic legal titles, headings and paragraphs must be written in Arabic script.
- Update `lastUpdated` (and its label) whenever you revise a page; format it as display text, for example `24 December 2026` / `24 ديسمبر 2026`.

If a required field is empty, missing or malformed, the build throws `Invalid site content at <path>: <reason>` naming the exact field (for example `ar.legal.privacy.sections[0].paragraphs[1]`).

### 3.3 Arabic and RTL notes

- The Arabic page renders with `<html lang="ar" dir="rtl">`; layout mirrors through CSS logical properties, not duplicated styles. Avoid directional words like "left/right" unless the meaning is spatial.
- Headings use Noto Naskh Arabic Variable; body text uses IBM Plex Sans Arabic. Keep Arabic headlines reasonably concise — display sizes are fluid and long lines wrap more than in English.
- Latin technical names inside Arabic copy (`Astro`, `TypeScript`, `WebGL2`) are fine, especially in stacks and badges.
- `meta.ogLocale` is `en_US` for English and `ar` for Arabic in the current data.

---

## 4. Projects

The Work section lists projects from `packages/content/data/projects.json` (version 4) in file order, with the flagship `ysa-studio-platform` always pinned first, followed by the "open slot" card.

> **Version 4 only.** The top-level file must be `{ "version": 4, "projects": [ … ] }`. Any other version stops the build with `Unsupported projects.json version … Expected version 4.` The retired admin formats v1–v3 are no longer read.

### 4.1 Project shape

| Field | Required | Type / limits | Notes |
| --- | --- | --- | --- |
| `id` | yes | lowercase slug, `^[a-z0-9]+(?:-[a-z0-9]+)*$`, ≤ 64 | Stable. Keep the flagship id as `ysa-studio-platform`. Duplicate ids keep the first entry. |
| `status` | yes | `live`, `in-progress`, `concept` or `archived` | Drives the badge dot/tone; label falls back to `work.statusLabels[status]`. |
| `year` | yes | four digits, `^\d{4}$` | Shown in the card kicker. |
| `title` | yes | localized `{ en, ar }`, ≤ 80 each | Required in both languages or the project is skipped. |
| `summary` | yes | localized `{ en, ar }`, ≤ 2000 each | Multi-line allowed; line endings normalized, 3+ newlines collapsed to a blank line. |
| `subtitle` | no | localized, ≤ 140 each | Omit if incomplete in either language. |
| `client` | no | localized, ≤ 80 each | Shown as "For …" / "لصالح …" using `work.labels.forWhom`. |
| `statusLabel` | no | localized, ≤ 80 each | Badge text override; leave empty to use `work.statusLabels`. |
| `website` | no | absolute `http(s)` URL, ≤ 2048 | Normalized `URL.href`; shown as the localized "Visit website" button (`work.labels.visitSite`) opening in a new tab. Invalid values are omitted. |
| `highlights` | no | localized `{ en: string[], ar: string[] }` | Non-empty in both languages; up to 8 items each, each item ≤ 220 characters. |
| `stack` | no | localized `{ en: string[], ar: string[] }` | Non-empty in both languages; up to 12 items each, each item ≤ 220 characters. |
| `layers` | no | list of `{ id, label, caption }`, up to 4 | `id` is `system`, `motion`, `bilingual` or `performance` (unique). `label` localized ≤ 60, `caption` localized ≤ 240. Invalid/incomplete layers are skipped; the rest are kept. A project with valid layers and no complete screenshots shows `CaseStudyVisual.astro`. |
| `screens` | no | `{ desktop: { light, dark }, mobile: { light, dark } }` | Each value must match `/work/<lowercase-slug>.(webp|png|jpg|jpeg)` and exist in `apps/web/public/work/`. Included only when **all four** are valid; otherwise ignored as a whole. |

Required fields are strict: any invalid required field drops that project entry (duplicate ids also keep only the first). Optional fields are tolerant and omitted individually when incomplete or invalid. Width/height for screenshots is read from the image file headers at build time by `apps/web/src/lib/project-images.ts`; missing/unreadable files simply omit dimensions.

**Launch data:** `projects.json` contains only the flagship `ysa-studio-platform` (`status: "live"`, `year: "2026"`, four layers in the order `system → motion → bilingual → performance`, highlights, stack, no website, no screenshots). No real client projects exist yet.

### 4.2 Editing through Pages CMS

Open **Projects**. Each project card exposes:

- ID, status, year, website URL.
- English and Arabic tabs/sections for title, subtitle, client, status badge override, summary, highlights and stack (localized fields are `{ en, ar }`; highlights/stack are separate lists per language).
- Platform map layers (up to 4) with layer id and localized label/caption.
- Screenshots: desktop light/dark and mobile light/dark image pickers backed by the **Project screenshots** media library (`apps/web/public/work` → `/work`).

Media rules: WebP, PNG, JPG or JPEG, up to 8 MB; uploads are renamed to lowercase URL-safe names (`rename: safe`). Capture desktop at a consistent window size and mobile at a consistent phone size, one light and one dark capture each, so the CSS theme swap does not change layout. To remove a project, delete its card; its image files stay in the media library and can be reused or deleted there.

### 4.3 Editing JSON directly

Keep the version 4 shape and the four `/work/…` paths in `screens`. If you add a new project, make sure every optional bilingual field is complete in both languages or absent. Pinned flagship rules: keep `ysa-studio-platform` in the list, keep its layer ids in order, and keep its English/Arabic text distinct. The content test allows the flagship to gain a complete set of real screenshots or a real website URL later; while absent, the flagship keeps its generative platform map.

### 4.4 Checklist before publishing a case study

- It is real work you can demonstrate or link to, with the client's permission.
- Every highlight is something you can back up. Outcomes without measurements are fine; invented measurements are not.
- English and Arabic are both complete, with matching structure.
- Required fields are valid; the project appears in `npm run dev`/`preview` after a rebuild.
- All four screenshots are uploaded if using the showcase; otherwise the layers diagram is intentional.

---

## 5. What the content tests enforce

- **`packages/content/src/content.test.ts`** — data files are root-localized and shaped as expected; `projects.json` is version 4 with the flagship present; no forbidden filler/empty strings; no invented metrics; navigation ids unique and CTA anchors valid; non-empty principles/capabilities/labels; legal pages structured (≥3 sections, paragraphs >20 chars, no email, mention GitHub Pages, no invented entity/address terms); not-found locale switch; bilingual shape parity; identical hrefs/anchors/project ids across locales; distinct English/Arabic copy and Arabic script checks; flagship pinned first with layers, valid optional media and unique ids; `SITE_CONFIG` equals the real launch defaults and contains no `.example`/placeholder values and is frozen.
- **`packages/content/src/settings.test.ts`** — URL/email/social normalization and strict validation (scheme, credentials, query/hash, trailing slash, forbidden chars, length limits, platform list, incomplete socials).
- **`packages/content/src/projects.test.ts`** — version 4 requirement, required-field drops, optional-field tolerance, localized lists, layers dedupe/order/limits, four-image completeness and filename patterns, website normalization, flagship pinning, duplicate ids and file ordering.
- **`apps/web/src/lib/site.test.ts`** — env override fallback/failure, canonical/absolute/legal path/mailto helpers, placeholder guard against `.example` values in `SITE_CONFIG`.
- **`apps/web/src/lib/project-images.test.ts`** — WebP (VP8/VP8L/VP8X), PNG and JPEG dimension parsing, plus missing/unsafe path handling.

The browser suite (`npm run test:e2e`) additionally checks real email/social/legal links, footer grid breakpoints, legal pages EN/AR with and without JavaScript, `CNAME`, `.nojekyll`, sitemap/robots, zero console errors/warnings and zero horizontal overflow.

If a guard fails, fix the content — only relax a guard in the same change if the requirement itself has changed, and say why.

---

## 6. Assets, fonts and metadata

- **Fonts:** self-hosted `@fontsource` packages imported in `apps/web/src/layouts/Layout.astro` (Instrument Serif, Space Grotesk Variable, JetBrains Mono Variable for Latin; Noto Naskh Arabic Variable, IBM Plex Sans Arabic for Arabic). The token font stacks in `packages/theme-engine/src/tokens/shared.ts` reference those exact family names. If you swap a font, update both the import and the token stack, then run `npm run tokens:css`.
- **Open Graph image:** `apps/web/public/og/og-default.png` (1200×630) is generated by `scripts/generate-og-image.ts` from the brand geometry. Regenerate with `npm run og:image`. `meta.ogLocale` feeds `og:locale`; title/description come from `meta.title` / `meta.description`.
- **Icons / manifest:** `npm run tokens:css` regenerates `public/icons/icon.svg` and `public/site.webmanifest` from `@ysa/design-engine` and `SITE_CONFIG`.
- **Page metadata:** `Layout.astro` renders title, description, canonical, `hreflang` (current locale, alternate, `x-default` → English), Open Graph/Twitter tags, theme-color, manifest and JSON-LD (`ProfessionalService` with `sameAs` from `socials`, `WebSite`). Legal pages pass their own title/description/path/alternate path and skip the experience layer.
- **`CNAME` and `.nojekyll`:** `apps/web/src/pages/CNAME.ts` writes the host of the final `siteUrl` at build time (`ysa.ai.studio`); `apps/web/public/.nojekyll` is copied to `dist/` so GitHub Pages serves `_astro`. Do not edit `CNAME` by hand; change `siteUrl` in **Site settings**.
- **Media folder:** `apps/web/public/work/` contains `.gitkeep` until real screenshots are uploaded; files placed there are copied to `dist/work/` by the build.

---

## 7. Verify your change

```bash
npm test -- packages/content   # content, settings and project guards
npm run check                  # tokens + typecheck + lint + all tests
npm run verify                 # check + production build into apps/web/dist
npm run preview                # serve the build locally and proof-read /, /ar/ and the legal pages
npm run test:e2e               # build + Playwright smoke suite (needs installed Google Chrome)
npm run format:check           # Prettier (run `npm run format` to fix)
```
