import type {
  Locale,
  ProjectContent,
  ProjectLayerContent,
  ProjectLayerId,
  ProjectScreenshot,
  ProjectScreens,
  ProjectStatus,
  WorkContent,
} from './types';

/**
 * Projects shown in the Work section live in `packages/content/data/projects.json`
 * (version 4), edited through Pages CMS. Everything here is pure (no I/O, no
 * JSON import) so the parser and builders can be unit tested and reused freely.
 */

export const PROJECT_STATUSES = [
  'live',
  'in-progress',
  'concept',
  'archived',
] as const satisfies readonly ProjectStatus[];

export const PROJECT_LAYER_IDS = [
  'system',
  'motion',
  'bilingual',
  'performance',
] as const satisfies readonly ProjectLayerId[];

/** The flagship id is pinned first by `assembleProjects`; keep it stable. */
export const FLAGSHIP_PROJECT_ID = 'ysa-studio-platform';

/**
 * Version 4 is the unified format: the flagship and every owner-added project
 * share one shape. Older admin formats (v1–v3) are retired and rejected.
 */
export const PROJECTS_FILE_VERSION = 4;

export function isSupportedProjectsFileVersion(version: unknown): boolean {
  return version === PROJECTS_FILE_VERSION;
}

export const PROJECT_LIMITS = Object.freeze({
  idMax: 64,
  titleMax: 80,
  subtitleMax: 140,
  summaryMax: 2000,
  clientMax: 80,
  statusLabelMax: 80,
  listItemMax: 220,
  highlightsMax: 8,
  stackMax: 12,
  layersMax: 4,
  layerLabelMax: 60,
  layerCaptionMax: 240,
  websiteMax: 2048,
});

export const PROJECT_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PROJECT_YEAR_PATTERN = /^\d{4}$/;

/** Public folder where project screenshots are stored (`apps/web/public/work`). */
export const PROJECT_ASSET_PREFIX = '/work/';
/** Filename accepted by the parser (matches Pages CMS `rename: safe` output). */
export const WORK_ASSET_FILENAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:webp|png|jpe?g)$/;
/** Public path pattern stored in `projects.json` by the image fields. */
export const WORK_ASSET_SRC_PATTERN = /^\/work\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:webp|png|jpe?g)$/;

export interface LocalizedText {
  readonly en: string;
  readonly ar: string;
}

export interface LocalizedTextList {
  readonly en: readonly string[];
  readonly ar: readonly string[];
}

/** Light- and dark-theme screenshot paths for one platform. */
export interface ProjectScreenshotRefs {
  readonly light: string;
  readonly dark: string;
}

/** All four screenshot paths; the public `screens` is only built when complete. */
export interface ProjectScreensRecord {
  readonly desktop: ProjectScreenshotRefs;
  readonly mobile: ProjectScreenshotRefs;
}

export interface ProjectLayerRecord {
  readonly id: ProjectLayerId;
  readonly label: LocalizedText;
  readonly caption: LocalizedText;
}

/** A project as persisted in `projects.json` (version 4). */
export interface ProjectRecord {
  readonly id: string;
  readonly status: ProjectStatus;
  readonly year: string;
  readonly title: LocalizedText;
  readonly subtitle?: LocalizedText;
  readonly client?: LocalizedText;
  /** Optional badge override; falls back to `work.statusLabels[status]`. */
  readonly statusLabel?: LocalizedText;
  readonly summary: LocalizedText;
  readonly website?: string;
  readonly highlights?: LocalizedTextList;
  readonly stack?: LocalizedTextList;
  readonly layers?: readonly ProjectLayerRecord[];
  readonly screens?: ProjectScreensRecord;
}

export interface ProjectsFile {
  readonly version: typeof PROJECTS_FILE_VERSION;
  readonly projects: readonly ProjectRecord[];
}

export function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === 'string' && (PROJECT_STATUSES as readonly string[]).includes(value);
}

export function isProjectLayerId(value: unknown): value is ProjectLayerId {
  return typeof value === 'string' && (PROJECT_LAYER_IDS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Trims text, removes NUL characters and enforces the shared length limit.
 * Returns null when the value is missing, empty or too long.
 */
export function normalizeProjectText(
  value: unknown,
  maxLength: number,
  singleLine: boolean,
): string | null {
  if (typeof value !== 'string') return null;
  let text = value.replace(/\u0000/g, '').trim();
  if (singleLine) {
    text = text.replace(/\s+/g, ' ');
  } else {
    text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
  }
  if (text.length === 0 || [...text].length > maxLength) return null;
  return text;
}

export type NormalizedProjectWebsite =
  { readonly ok: true; readonly value: string | null } | { readonly ok: false };

const WEBSITE_FORBIDDEN_CHARS = /[\s\u0000-\u001f\u007f]/u;

/**
 * Validates an optional project website. Missing or empty input is valid and
 * maps to `null`. Only absolute http/https URLs are accepted; the returned URL
 * is the normalized `URL.href`.
 */
export function normalizeProjectWebsite(value: unknown): NormalizedProjectWebsite {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false };
  const trimmed = value.replace(/\u0000/g, '').trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if ([...trimmed].length > PROJECT_LIMITS.websiteMax) return { ok: false };
  if (WEBSITE_FORBIDDEN_CHARS.test(trimmed)) return { ok: false };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false };
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    return { ok: false };
  }
  const href = parsed.href;
  if ([...href].length > PROJECT_LIMITS.websiteMax) return { ok: false };
  return { ok: true, value: href };
}

function parseLocalizedText(
  value: unknown,
  maxLength: number,
  singleLine: boolean,
): LocalizedText | null {
  if (!isRecord(value)) return null;
  const en = normalizeProjectText(value.en, maxLength, singleLine);
  const ar = normalizeProjectText(value.ar, maxLength, singleLine);
  if (en === null || ar === null) return null;
  return Object.freeze({ en, ar });
}

function parseTextList(value: unknown, maxItems: number): readonly string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxItems) return null;
  const items: string[] = [];
  for (const entry of value) {
    const text = normalizeProjectText(entry, PROJECT_LIMITS.listItemMax, true);
    if (text === null) return null;
    items.push(text);
  }
  return Object.freeze(items);
}

function parseLocalizedList(value: unknown, maxItems: number): LocalizedTextList | undefined {
  if (!isRecord(value)) return undefined;
  const en = parseTextList(value.en, maxItems);
  const ar = parseTextList(value.ar, maxItems);
  if (!en || !ar) return undefined;
  return Object.freeze({ en, ar });
}

function parseScreenshotSrc(value: unknown): string | null {
  return typeof value === 'string' && WORK_ASSET_SRC_PATTERN.test(value) ? value : null;
}

function parseScreenshotPair(value: unknown): ProjectScreenshotRefs | undefined {
  if (!isRecord(value)) return undefined;
  const light = parseScreenshotSrc(value.light);
  const dark = parseScreenshotSrc(value.dark);
  if (!light || !dark) return undefined;
  return Object.freeze({ light, dark });
}

/**
 * Screenshots are included only when both platforms carry a complete light/dark
 * pair; a partial upload is ignored as a whole so the card falls back to the
 * generative visual instead of showing a half-empty gallery.
 */
function parseScreens(entry: Record<string, unknown>): ProjectScreensRecord | undefined {
  const desktop = parseScreenshotPair(entry.desktop);
  const mobile = parseScreenshotPair(entry.mobile);
  if (!desktop || !mobile) return undefined;
  return Object.freeze({ desktop, mobile });
}

function parseLayers(value: unknown): readonly ProjectLayerRecord[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<ProjectLayerId>();
  const layers: ProjectLayerRecord[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const { id } = entry;
    if (!isProjectLayerId(id) || seen.has(id)) continue;
    const label = parseLocalizedText(entry.label, PROJECT_LIMITS.layerLabelMax, true);
    const caption = parseLocalizedText(entry.caption, PROJECT_LIMITS.layerCaptionMax, true);
    if (!label || !caption) continue;
    seen.add(id);
    layers.push(Object.freeze({ id, label, caption }));
    if (layers.length === PROJECT_LIMITS.layersMax) break;
  }
  return layers.length > 0 ? Object.freeze(layers) : undefined;
}

function parseOptionalLocalizedText(
  value: unknown,
  maxLength: number,
  singleLine: boolean,
): LocalizedText | undefined {
  return parseLocalizedText(value, maxLength, singleLine) ?? undefined;
}

function parseProjectRecord(entry: unknown): ProjectRecord | null {
  if (!isRecord(entry)) return null;
  const { id, status, year, website } = entry;
  if (typeof id !== 'string' || id.length > PROJECT_LIMITS.idMax || !PROJECT_ID_PATTERN.test(id)) {
    return null;
  }
  if (!isProjectStatus(status)) return null;
  if (typeof year !== 'string') return null;
  const normalizedYear = year.trim();
  if (!PROJECT_YEAR_PATTERN.test(normalizedYear)) return null;

  const title = parseLocalizedText(entry.title, PROJECT_LIMITS.titleMax, true);
  const summary = parseLocalizedText(entry.summary, PROJECT_LIMITS.summaryMax, false);
  if (!title || !summary) return null;

  const subtitle = parseOptionalLocalizedText(entry.subtitle, PROJECT_LIMITS.subtitleMax, true);
  const client = parseOptionalLocalizedText(entry.client, PROJECT_LIMITS.clientMax, true);
  const statusLabel = parseOptionalLocalizedText(
    entry.statusLabel,
    PROJECT_LIMITS.statusLabelMax,
    true,
  );
  const highlights = parseLocalizedList(entry.highlights, PROJECT_LIMITS.highlightsMax);
  const stack = parseLocalizedList(entry.stack, PROJECT_LIMITS.stackMax);
  const layers = parseLayers(entry.layers);
  const screens = parseScreens(entry);
  const normalizedWebsite = normalizeProjectWebsite(website);
  const url = normalizedWebsite.ok ? normalizedWebsite.value : null;

  return Object.freeze({
    id,
    status,
    year: normalizedYear,
    title,
    summary,
    ...(subtitle ? { subtitle } : {}),
    ...(client ? { client } : {}),
    ...(statusLabel ? { statusLabel } : {}),
    ...(highlights ? { highlights } : {}),
    ...(stack ? { stack } : {}),
    ...(layers ? { layers } : {}),
    ...(screens ? { screens } : {}),
    ...(url ? { website: url } : {}),
  });
}

/**
 * Tolerant entry parser for `projects.json` version 4. Required fields (`id`,
 * `status`, `year`, bilingual `title` and `summary`) must be valid or the entry
 * is dropped; optional fields that are incomplete or invalid are omitted
 * individually. Duplicate ids keep the first valid entry; file order is
 * preserved.
 */
export function parseProjectsFile(raw: unknown): ProjectRecord[] {
  if (!isRecord(raw)) return [];
  if (!isSupportedProjectsFileVersion(raw.version)) {
    throw new Error(
      `Unsupported projects.json version ${JSON.stringify(raw.version)}. Expected version ${PROJECTS_FILE_VERSION}.`,
    );
  }
  if (!Array.isArray(raw.projects)) return [];
  const seen = new Set<string>();
  const projects: ProjectRecord[] = [];
  for (const entry of raw.projects) {
    const project = parseProjectRecord(entry);
    if (!project || seen.has(project.id)) continue;
    seen.add(project.id);
    projects.push(project);
  }
  return projects;
}

/** Maps a stored project to the public `ProjectContent` shape for one locale. */
export function buildProjectContent(
  project: ProjectRecord,
  work: WorkContent,
  locale: Locale,
): ProjectContent {
  const title = project.title[locale];
  const toScreenshot = (
    src: string,
    platformLabel: string,
    modeLabel: string,
  ): ProjectScreenshot => ({
    src,
    alt: `${title} — ${platformLabel} (${modeLabel})`,
  });

  let screens: ProjectScreens | undefined;
  if (project.screens) {
    screens = {
      desktop: {
        light: toScreenshot(
          project.screens.desktop.light,
          work.labels.desktopView,
          work.labels.lightMode,
        ),
        dark: toScreenshot(
          project.screens.desktop.dark,
          work.labels.desktopView,
          work.labels.darkMode,
        ),
      },
      mobile: {
        light: toScreenshot(
          project.screens.mobile.light,
          work.labels.mobileView,
          work.labels.lightMode,
        ),
        dark: toScreenshot(
          project.screens.mobile.dark,
          work.labels.mobileView,
          work.labels.darkMode,
        ),
      },
    };
  }

  const layers = project.layers?.map((layer): ProjectLayerContent => ({
    id: layer.id,
    label: layer.label[locale],
    caption: layer.caption[locale],
  }));

  return {
    id: project.id,
    title,
    ...(project.subtitle ? { subtitle: project.subtitle[locale] } : {}),
    status: project.status,
    statusLabel: project.statusLabel?.[locale] ?? work.statusLabels[project.status],
    year: project.year,
    summary: project.summary[locale],
    ...(project.highlights ? { highlights: project.highlights[locale] } : {}),
    ...(project.stack ? { stack: project.stack[locale] } : {}),
    ...(project.client ? { client: project.client[locale] } : {}),
    ...(project.website ? { link: { label: work.labels.visitSite, href: project.website } } : {}),
    ...(layers && layers.length > 0 ? { layers } : {}),
    ...(screens ? { screens } : {}),
  };
}

/**
 * Builds every project for a locale. The flagship (`ysa-studio-platform`) is
 * always pinned first; the remaining projects keep the editor's file order.
 */
export function assembleProjects(
  records: readonly ProjectRecord[],
  work: WorkContent,
  locale: Locale,
): ProjectContent[] {
  const built = records.map((project) => buildProjectContent(project, work, locale));
  const flagship = built.find((project) => project.id === FLAGSHIP_PROJECT_ID);
  if (!flagship) return built;
  return [flagship, ...built.filter((project) => project.id !== FLAGSHIP_PROJECT_ID)];
}
