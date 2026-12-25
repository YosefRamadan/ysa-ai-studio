# ADR-0008 — Optional project website link

- **Status:** Superseded in part by [ADR-0009](./0009-pages-cms-and-launch-content.md) — the public website link stays; the admin, the legacy versions and the stored-file schema are replaced by Pages CMS and `projects.json` version 4.
- **Date:** 2026-12-24
- **Amends:** [ADR-0005](./0005-local-single-user-admin.md) (project fields), [ADR-0007](./0007-light-and-dark-screenshots.md) (screenshot storage and public presentation unchanged; `projects.json` schema moves to version 3)

## Context

The owner asked for a website-link field on the projects page. Until now an admin-added project stored a bilingual title and description, the client, the current status and four screenshots (desktop/mobile × light/dark), but no link to the live product. The public `ProjectContent` type already had an optional `link?: { label, href }` field that no component rendered, and `WorkContent['labels']` had no localized label for visiting a project's website.

`packages/content/data/projects.json` is a versioned tracked file shared by the static build and the admin server. Existing owner installations may still hold version 1 files (single screenshots per platform) or version 2 files (light/dark pairs), so any schema change must keep both readable.

## Decision

1. **Schema version 3 (`projects.json`).** `StoredProject` gains an optional `website?: string` and `PROJECTS_FILE_VERSION` becomes `3`. `parseStoredProjects` and `isSupportedProjectsFileVersion` still accept version 1 and version 2 files, and the admin rewrites the file as version 3 on the next save. The tracked repository file is `{ "version": 3, "projects": [] }`.
2. **Optional, validated http/https URL.** A new pure helper `normalizeProjectWebsite` in `@ysa/content/projects` is shared by the tolerant parser and the admin server. Missing or blank input is valid and means "no website" (the property is omitted from stored data). Non-empty input must be a single absolute `http:` or `https:` URL with a hostname, no whitespace or control characters, and at most 2048 characters (enforced before and after `URL.href` normalization). The stored value is the normalized `URL.href`; anything else is rejected. The tolerant parser drops entries with an invalid website (consistent with its other fields), and the admin's strict read treats such a file as invalid instead of silently dropping an entry.
3. **Admin field and list link.** The Arabic RTL project form gets an optional `#website` field (`type="url"`, `dir="ltr"`, `maxlength="2048"`, with a hint that it must start with `https://` or `http://`). The browser validates it before sending and the server returns a `website` field error for bad input. Editing loads the current URL; clearing the input removes the link on save. The admin project list shows the stored URL as an external link (`target="_blank"`, `rel="noopener noreferrer"`, isolated LTR text) when present.
4. **Public presentation.** `buildProjectContent` maps a stored website to the existing `ProjectContent.link` using new localized labels `work.labels.visitSite` ("Visit website" / "زيارة الموقع"). `HomePage.astro` renders it inside the project card as a secondary `ButtonLink` with the existing `globe` icon, `target="_blank"`, `rel="noopener noreferrer"`, and a visually hidden localized new-tab note (`work.labels.newTab`: "Opens in a new tab" / "يفتح في تبويب جديد"). The link is omitted entirely when a project has no website, and the flagship (which has no stored website) is unchanged. No new dependency, script, token or layout component was added; the existing button styles, focus ring, reduced-motion rules and theme tokens apply.
5. **Tests and guards.** `projects.test.ts` covers URL normalization/rejection, optional website parsing, legacy version acceptance and localized link mapping; `service.test.ts` and `server.test.ts` cover optional create, invalid rejection, edit clearing, legacy version 2 reading and rewriting as version 3; the read-only admin Playwright spec checks that `#website` is present and not required and that an empty submit still stops at the other required fields. The stored-data guard already asserts the file matches `PROJECTS_FILE_VERSION`.

## Consequences

- A project card shows a "Visit website" / "زيارة الموقع" action only when the owner supplied a valid URL; leaving the field empty keeps the previous card without any placeholder link.
- `projects.json` moves to version 3. Version 1 and version 2 files keep building and are upgraded on the next admin save; no manual migration is needed.
- URLs are normalized on save (for example `https://example.com` is stored as `https://example.com/`), so the admin list and public link use one canonical form.
- External links open in a new tab with `noopener noreferrer`; screen-reader users hear the new-tab note. No navigation or popup is opened automatically.
- The `link` field on `ProjectContent` is now actually rendered; the content type stays compatible with the flagship that omits it.

## Alternatives considered

- **Require the website on every project:** rejected — not every project has a public website (concepts, in-progress and archived work may have none), and a required field would force a fake or placeholder URL.
- **Ask for separate English and Arabic link labels in the admin:** rejected — the action label is interface copy, not project data; fixed localized labels keep the admin form short and guarantee EN/AR parity.
- **Accept bare domains and auto-prepend `https://`:** rejected — implicit rewriting surprises the owner and makes typos look valid; requiring an explicit `http://` or `https://` scheme keeps validation predictable and blocks unsafe schemes such as `javascript:` or `data:`.
- **Render the raw URL as the link text:** rejected — long URLs crowd the card and wrap poorly in RTL; a short localized action label with a globe icon is clearer and works in both locales.
- **Keep schema version 2 because the parser is tolerant:** rejected — storing an optional field without a version bump would leave the file format ambiguous to future guards and tools; version 3 makes the new shape explicit while legacy readers stay supported.
- **Open the link in the same tab:** rejected — the portfolio page is the primary context; a new tab preserves the visitor's place. `rel="noopener noreferrer"` prevents access to the opener window.
