# ADR-0007 — Light and dark screenshots per platform

- **Status:** Superseded in part by [ADR-0009](./0009-pages-cms-and-launch-content.md) — the public light/dark showcase stays; the admin and the stored-file schema are replaced by Pages CMS and `projects.json` version 4.
- **Date:** 2026-12-24
- **Amends:** [ADR-0005](./0005-local-single-user-admin.md) (screenshot storage and public presentation)
- **Amended by:** [ADR-0008](./0008-project-website-link.md) — `projects.json` moves to version 3 with an optional project website; the tracked data file is now `{ "version": 3, "projects": [] }`. The light/dark screenshot storage and presentation below are unchanged.

## Context

ADR-0005 gave admin-added projects one desktop screenshot and one mobile screenshot. The public site ships two themes — Obsidian (dark, the default) and Slate (light) — switched live through `data-theme` on `<html>`. A stored project therefore showed the same captures whatever theme the visitor was using, so a light-mode capture could appear inside the dark site or a dark capture inside the light site.

The owner asked for each project to have a light-mode screenshot and a dark-mode screenshot for every platform (desktop and mobile). `packages/content/data/projects.json` is a versioned tracked file read both by the static build and by the admin server; the repository file is empty, but an existing owner installation could still hold a version 1 file with single screenshots.

## Decision

1. **Schema version 2 (`projects.json`).** `StoredProject.desktop` and `StoredProject.mobile` each become a `{ light, dark }` screenshot pair, and `PROJECTS_FILE_VERSION` becomes `2`. The tolerant parser (`parseStoredProjects`) and the admin's version guard (`isSupportedProjectsFileVersion`) still accept version 1 files and treat a single screenshot as both `light` and `dark`, so an older file keeps building and is rewritten as version 2 on the next admin save.
2. **Four uploads in the admin.** The form groups screenshot inputs by platform (الكمبيوتر / الهاتف), each with a light and a dark file input. All four are required on create; on edit any subset can be replaced, leaving the other slots untouched. Browser-side resize limits stay per platform (desktop max width 1600 px, mobile max width 720 px); server validation is unchanged per file. The admin project list shows the capture matching the active admin theme.
3. **Asset naming.** Files land in `apps/web/public/work/<id>-<platform>-<theme>-<8hex>.<webp|png|jpg>` — kinds `desktop-light`, `desktop-dark`, `mobile-light`, `mobile-dark`. Replaced files are removed only after the data file no longer references them. When a version 1 project reuses the same legacy file for both themes, that file stays on disk while any slot still references it.
4. **Theme-linked public presentation without JavaScript.** `buildProjectContent` maps each pair to `screens.desktop.{light,dark}` and `screens.mobile.{light,dark}` with localized alt text naming the platform and theme (new `work.labels.lightMode` / `darkMode`). `ProjectShowcase.astro` renders both captures of a platform stacked in the same CSS grid cell; `visibility` driven by `:root[data-theme='slate']` shows the light capture in Slate and the dark capture in Obsidian. Both captures keep a layout box, so the inactive one still lazy-loads near the viewport and switching themes is instant with no layout shift. Without JavaScript no `data-theme` is set, so the dark capture shows by default. No new script, engine, token or dependency.
5. **Guards and tests follow the new shape.** The stored-data guard checks all four slots against `/work/<id>-<platform>-<theme>-<8hex>.<ext>`; unit and HTTP tests cover four-file creation, partial replacement (only the changed slot is replaced and its old file removed), version 1 reading/upgrade, and the admin E2E empty-form check expects errors on the four upload fields.

## Consequences

- A stored project now has four screenshot files instead of two; the admin shows two platform groups of two uploads.
- `projects.json` moves to version 2. Version 1 files remain readable and are upgraded on the next save; the tracked data file in this repository is `{ "version": 2, "projects": [] }`, so no migration step is needed today.
- A visitor sees only the capture matching the active theme. The other capture stays in the static HTML and is revealed by the existing `data-theme` switch (boot script + theme toggle) with no extra request.
- Screenshots of the same platform can differ slightly in aspect ratio; both are laid out at 100 % width and the frame takes the height of the taller capture, so matching window sizes for light and dark captures are recommended in `CONTENT_GUIDE.md`.

## Alternatives considered

- **Show light and dark captures side by side:** rejected — doubles the visual weight of every project card and misrepresents the live product, which itself has one active theme.
- **Swap image `src` from JavaScript when the theme changes:** rejected — duplicates theme state outside the existing `data-theme` attribute and fails without JavaScript.
- **Use `<picture>` with `prefers-color-scheme`:** rejected — the site theme is an explicit user preference stored in `localStorage` (or the site default), not just an OS media query.
- **Derive the second theme with CSS filters:** rejected — would show an altered image instead of a real screenshot.
- **Require a destructive migration of `projects.json` to version 2:** rejected — tolerant reading of single-screenshot entries keeps older owner files building until they are next saved through the admin.
