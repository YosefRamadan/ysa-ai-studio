export type Locale = 'en' | 'ar';
export type Direction = 'ltr' | 'rtl';

export interface LinkContent {
  readonly label: string;
  readonly href: string;
}

export interface SectionLink {
  /** Section id on the page (without '#'). */
  readonly id: 'studio' | 'work' | 'contact';
  readonly label: string;
}

export interface MetaContent {
  readonly title: string;
  readonly description: string;
  readonly ogLocale: string;
}

export interface NavContent {
  readonly skipToContent: string;
  readonly homeLabel: string;
  readonly sections: readonly SectionLink[];
  readonly menu: {
    readonly open: string;
    readonly close: string;
    readonly label: string;
    readonly drawerTitle: string;
  };
  readonly progressLabel: string;
  readonly theme: {
    readonly groupLabel: string;
    readonly toLight: string;
    readonly toDark: string;
  };
  readonly language: {
    /** Label shown on the switch link, written in the target language. */
    readonly switchTo: string;
    readonly switchLabel: string;
    readonly currentLabel: string;
  };
}

export interface BootContent {
  readonly label: string;
  readonly caption: string;
  /** Shown inside the boot overlay if the runtime fails to start. */
  readonly errorTitle: string;
  /** Button that dismisses the boot error overlay and reveals the static page. */
  readonly continueLabel: string;
  /** Small mono label above the boot diagnostics line. */
  readonly diagnosticsLabel: string;
}

export interface HeroContent {
  readonly eyebrow: string;
  readonly titleLead: string;
  readonly titleAccent: string;
  readonly description: string;
  readonly primaryCta: LinkContent;
  readonly secondaryCta: LinkContent;
  readonly scrollCue: string;
  readonly capabilitiesLabel: string;
  readonly capabilities: readonly string[];
}

export interface PrincipleContent {
  readonly title: string;
  readonly description: string;
}

export interface StudioContent {
  readonly eyebrow: string;
  readonly title: string;
  readonly lead: string;
  readonly paragraphs: readonly string[];
  readonly principles: readonly PrincipleContent[];
  readonly capabilitiesTitle: string;
  readonly capabilities: readonly string[];
  readonly platformLabel: string;
  readonly platformNote: string;
}

/** Statuses available for projects in `data/projects.json` (Pages CMS select). */
export type ProjectStatus = 'live' | 'in-progress' | 'concept' | 'archived';

/** Layers of the generative case-study diagram, revealed top to bottom. */
export type ProjectLayerId = 'system' | 'motion' | 'bilingual' | 'performance';

export interface ProjectLayerContent {
  readonly id: ProjectLayerId;
  readonly label: string;
  readonly caption: string;
}

/** A real screenshot of the shipped project. When present it replaces the generative visual. */
export interface ProjectScreenshot {
  readonly src: string;
  readonly alt: string;
  readonly width?: number;
  readonly height?: number;
}

/** Light- and dark-theme screenshots for one platform. */
export interface ProjectScreenshotPair {
  readonly light: ProjectScreenshot;
  readonly dark: ProjectScreenshot;
}

/** Desktop + mobile screenshots attached to a project, each in both themes. */
export interface ProjectScreens {
  readonly desktop: ProjectScreenshotPair;
  readonly mobile: ProjectScreenshotPair;
}

export interface ProjectContent {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly status: ProjectStatus;
  readonly statusLabel: string;
  readonly year: string;
  readonly summary: string;
  readonly highlights?: readonly string[];
  readonly stack?: readonly string[];
  /** Client or owner the project was made for ("For" / "لصالح"). */
  readonly client?: string;
  /** External project link (the live website), shown on the card when present. */
  readonly link?: LinkContent;
  /** Factual platform layers rendered as the generative case-study frame. */
  readonly layers?: readonly ProjectLayerContent[];
  /** Real product screenshot; takes precedence over `layers` when a project ships one. */
  readonly screenshot?: ProjectScreenshot;
  /** Desktop and mobile screenshots from `apps/web/public/work`, each in both themes. */
  readonly screens?: ProjectScreens;
}

export interface OpenSlotContent {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly cta: LinkContent;
}

export interface WorkContent {
  readonly eyebrow: string;
  readonly title: string;
  readonly lead: string;
  readonly openSlot: OpenSlotContent;
  /** Localized fallback badge labels for project statuses. */
  readonly statusLabels: Readonly<Record<ProjectStatus, string>>;
  readonly labels: {
    readonly flagship: string;
    readonly year: string;
    readonly status: string;
    readonly highlights: string;
    readonly stack: string;
    readonly visual: string;
    readonly visualLabel: string;
    readonly forWhom: string;
    readonly desktopView: string;
    readonly mobileView: string;
    readonly lightMode: string;
    readonly darkMode: string;
    readonly visitSite: string;
    readonly newTab: string;
  };
}

export interface ContactContent {
  readonly eyebrow: string;
  readonly title: string;
  readonly lead: string;
  readonly emailCta: string;
  readonly copyEmail: string;
  readonly copied: string;
  readonly copyFailed: string;
  readonly directLabel: string;
  readonly socialLabel: string;
  readonly note: string;
  readonly emailSubject: string;
  readonly emailBody: string;
}

export interface FooterContent {
  readonly tagline: string;
  readonly note: string;
  readonly navLabel: string;
  readonly rights: string;
  readonly backToTop: string;
  readonly languageLabel: string;
  readonly socialLabel: string;
  readonly legalLabel: string;
  readonly privacy: string;
  readonly terms: string;
}

export interface LegalSectionContent {
  readonly heading: string;
  readonly paragraphs: readonly string[];
}

export interface LegalPageContent {
  readonly metaTitle: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly lead: string;
  readonly lastUpdatedLabel: string;
  readonly lastUpdated: string;
  readonly sections: readonly LegalSectionContent[];
  readonly contactTitle: string;
  readonly contactText: string;
  readonly contactCta: string;
  readonly backHome: string;
}

export type LegalPageId = 'privacy' | 'terms';

export interface LegalContent {
  readonly privacy: LegalPageContent;
  readonly terms: LegalPageContent;
}

export interface NotFoundContent {
  readonly metaTitle: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly homeCta: string;
  readonly contactCta: string;
  readonly switchLocaleLabel: string;
  readonly switchLocaleHref: string;
}

export interface SiteContent {
  readonly meta: MetaContent;
  readonly nav: NavContent;
  readonly boot: BootContent;
  readonly hero: HeroContent;
  readonly studio: StudioContent;
  readonly work: WorkContent;
  readonly contact: ContactContent;
  readonly footer: FooterContent;
  readonly legal: LegalContent;
  readonly notFound: NotFoundContent;
}

export const SOCIAL_PLATFORMS = [
  'linkedin',
  'github',
  'x',
  'instagram',
  'youtube',
  'website',
] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export interface SocialLink {
  readonly platform: SocialPlatform;
  readonly label: string;
  readonly href: string;
}

export interface SiteSettings {
  readonly siteUrl: string;
  readonly contactEmail: string;
  readonly socials: readonly SocialLink[];
}

export interface LocaleMeta {
  readonly code: Locale;
  /** BCP 47 language tag used for <html lang> and hreflang. */
  readonly htmlLang: string;
  readonly dir: Direction;
  /** URL path of the locale's landing page. */
  readonly route: string;
  /** Human label of the language, written in that language. */
  readonly label: string;
}
