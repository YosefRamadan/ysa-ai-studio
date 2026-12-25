import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { NavContent } from '@ysa/content';
import {
  INITIAL_NAVIGATION_STATE,
  NOOP_NAVIGATION_ACTIONS,
  RuntimeProvider,
  useRuntime,
} from '@ysa/react-integration';
import type { AppRuntime, SectionId } from '@ysa/react-integration';
import { Icon, LanguageSwitch, Logo, ThemeToggle } from '@ysa/ui';
import { ensureRuntime } from '../experience/bootstrap';

const SECTION_IDS = ['studio', 'work', 'contact'] as const;
const HEADER_OFFSET = 24;
const DIRECTION_THRESHOLD = 6;
const SPY_THRESHOLD_RATIO = 0.38;
const DESKTOP_QUERY = '(min-width: 900px)';

interface NavChromeState {
  readonly open: boolean;
  readonly scrolled: boolean;
  readonly direction: 'idle' | 'up' | 'down';
  readonly activeSection: SectionId;
}

const INITIAL_CHROME: NavChromeState = Object.freeze({
  open: INITIAL_NAVIGATION_STATE.open,
  scrolled: INITIAL_NAVIGATION_STATE.scrolled,
  direction: INITIAL_NAVIGATION_STATE.direction,
  activeSection: INITIAL_NAVIGATION_STATE.activeSection,
});

/**
 * Subscribes only to the navigation fields the chrome renders (open, scrolled,
 * direction, activeSection). Scroll progress changes every frame and is
 * intentionally excluded so the header never re-renders while scrolling.
 */
function useNavChrome(): NavChromeState {
  const runtime = useRuntime();
  const cache = useRef<NavChromeState>(INITIAL_CHROME);
  const subscribe = useCallback(
    (onChange: () => void) =>
      runtime ? runtime.stores.navigation.subscribe(onChange) : () => undefined,
    [runtime],
  );
  const getSnapshot = useCallback((): NavChromeState => {
    if (!runtime) return INITIAL_CHROME;
    const state = runtime.stores.navigation.getState();
    const previous = cache.current;
    if (
      previous.open === state.open &&
      previous.scrolled === state.scrolled &&
      previous.direction === state.direction &&
      previous.activeSection === state.activeSection
    ) {
      return previous;
    }
    const next: NavChromeState = {
      open: state.open,
      scrolled: state.scrolled,
      direction: state.direction,
      activeSection: state.activeSection,
    };
    cache.current = next;
    return next;
  }, [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, () => INITIAL_CHROME);
}

/**
 * Thin reading-progress line pinned to the top edge of the viewport. It lives
 * outside the header so it stays readable even while the header hides on
 * scroll down, and is updated straight from the store without React renders.
 */
function ProgressBar({ label }: { readonly label: string }): ReactNode {
  const runtime = useRuntime();
  const trackRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const bar = barRef.current;
    const store = runtime?.stores.navigation;
    if (!track || !bar || !store) return;
    const apply = (): void => {
      const progress = Math.min(1, Math.max(0, store.getState().progress));
      bar.style.transform = `scaleX(${progress})`;
      track.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    };
    apply();
    return store.subscribe(apply);
  }, [runtime]);

  return (
    <div
      ref={trackRef}
      className="nav__progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
    >
      <div ref={barRef} className="nav__progress-bar" />
    </div>
  );
}

/**
 * Tracks scroll position, direction, reading progress and the active section
 * into the navigation store. One rAF-throttled listener for the whole header.
 */
function useScrollTracker(runtime: AppRuntime | null): void {
  useEffect(() => {
    if (!runtime) return;
    const raf = runtime.platform.raf;
    const actions = runtime.navigation;
    const docEl = document.documentElement;
    let frame = 0;
    let lastY = Math.max(0, window.scrollY);
    let lastDirection: NavChromeState['direction'] = 'idle';
    let lastActive: SectionId = 'top';

    const measure = (): void => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      const viewportHeight = runtime.platform.viewport.getSize().height || window.innerHeight;
      const max = Math.max(1, docEl.scrollHeight - viewportHeight);
      const progress = Math.min(1, Math.max(0, y / max));
      const scrolled = y > HEADER_OFFSET;

      const delta = y - lastY;
      if (Math.abs(delta) > DIRECTION_THRESHOLD) {
        lastDirection = delta > 0 ? 'down' : 'up';
        lastY = y;
      }
      actions.setScroll({ scrolled, direction: lastDirection, progress });

      let active: SectionId = 'top';
      const atBottom = y + viewportHeight >= docEl.scrollHeight - 2;
      if (atBottom) {
        active = 'contact';
      } else {
        const threshold = viewportHeight * SPY_THRESHOLD_RATIO;
        for (const id of SECTION_IDS) {
          const section = document.getElementById(id);
          if (section && section.getBoundingClientRect().top <= threshold) active = id;
        }
      }
      if (active !== lastActive) {
        lastActive = active;
        actions.setActiveSection(active);
      }
    };

    const schedule = (): void => {
      if (!frame) frame = raf.request(measure);
    };

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    measure();

    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) raf.cancel(frame);
    };
  }, [runtime]);
}

export interface NavIslandProps {
  readonly nav: NavContent;
  /** Locale landing route ('/' or '/ar/'). */
  readonly homeHref: string;
  /** Same page in the other language. */
  readonly otherHref: string;
  /** BCP 47 tag of the other language. */
  readonly otherLang: string;
  /** Small note shown at the bottom of the mobile drawer. */
  readonly heroEyebrow: string;
}

function NavChrome({
  nav,
  homeHref,
  otherHref,
  otherLang,
  heroEyebrow,
}: NavIslandProps): ReactNode {
  const runtime = useRuntime();
  const { open, scrolled, direction, activeSection } = useNavChrome();
  const actions = runtime?.navigation ?? NOOP_NAVIGATION_ACTIONS;
  const drawerTitleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useScrollTracker(runtime);

  // Body scroll lock + focus restoration for the mobile drawer.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const menuButton = menuButtonRef.current;
    html.classList.add('nav-locked');
    return () => {
      html.classList.remove('nav-locked');
      if (menuButton && document.contains(menuButton)) {
        menuButton.focus({ preventScroll: true });
      }
    };
  }, [open]);

  // Focus trap, initial focus and Escape handling while the drawer is open.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusables = (): HTMLElement[] =>
      Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
    focusables()[0]?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        runtime?.navigation.close();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      const inside = active instanceof Node && panel.contains(active);
      if (event.shiftKey && (!inside || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    };

    const onKeyDownDocument = (event: KeyboardEvent): void => onKeyDown(event);
    document.addEventListener('keydown', onKeyDownDocument);
    return () => document.removeEventListener('keydown', onKeyDownDocument);
  }, [open, runtime]);

  // Close the drawer if the viewport grows into the desktop layout.
  useEffect(() => {
    if (!open || !runtime) return;
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = (): void => {
      if (media.matches) runtime.navigation.close();
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [open, runtime]);

  const hidden = scrolled && direction === 'down' && !open;

  return (
    <>
      <header
        className="nav"
        data-scrolled={scrolled ? 'true' : 'false'}
        data-hidden={hidden ? 'true' : 'false'}
        data-open={open ? 'true' : 'false'}
      >
        <div className="nav__inner">
          <Logo href={homeHref} label={nav.homeLabel} className="nav__brand" />

          <nav className="nav__links" aria-label={nav.menu.label}>
            {nav.sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="nav__link"
                aria-current={activeSection === section.id ? 'location' : undefined}
                data-cursor-role="link"
              >
                <span className="nav__link-label">{section.label}</span>
              </a>
            ))}
          </nav>

          <div className="nav__actions">
            <ThemeToggle labels={nav.theme} className="nav__theme" />
            <LanguageSwitch
              href={otherHref}
              lang={otherLang}
              label={nav.language.switchLabel}
              className="nav__lang"
            >
              {nav.language.switchTo}
            </LanguageSwitch>
            <button
              ref={menuButtonRef}
              type="button"
              className="nav__menu-button"
              aria-expanded={open}
              aria-controls="nav-drawer"
              aria-label={open ? nav.menu.close : nav.menu.open}
              onClick={actions.toggle}
              data-cursor-role="interactive"
            >
              <Icon name={open ? 'close' : 'menu'} />
            </button>
          </div>
        </div>
      </header>
      <ProgressBar label={nav.progressLabel} />

      {open ? (
        <div className="nav-drawer" id="nav-drawer">
          <div className="nav-drawer__scrim" aria-hidden="true" onClick={actions.close} />
          <div
            ref={panelRef}
            className="nav-drawer__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={drawerTitleId}
          >
            <div className="nav-drawer__head">
              <p className="nav-drawer__title" id={drawerTitleId}>
                {nav.menu.drawerTitle}
              </p>
              <button
                type="button"
                className="nav-drawer__close"
                onClick={actions.close}
                aria-label={nav.menu.close}
                data-cursor-role="interactive"
              >
                <Icon name="close" />
              </button>
            </div>
            <nav aria-label={nav.menu.label}>
              <ul className="nav-drawer__links">
                {nav.sections.map((section, index) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="nav-drawer__link"
                      aria-current={activeSection === section.id ? 'location' : undefined}
                      onClick={actions.close}
                      data-cursor-role="link"
                    >
                      <span className="nav-drawer__index" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="nav-drawer__label">{section.label}</span>
                      <Icon name="arrow-up-right" className="nav-drawer__arrow" />
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <p className="nav-drawer__note">{heroEyebrow}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

/**
 * Primary navigation island (RFC-015). Server-rendered inside the static page,
 * then hydrated with the shared runtime: theme toggle, language switch,
 * scroll-spy links, reading progress and an accessible mobile drawer.
 */
export default function NavIsland(props: NavIslandProps): ReactNode {
  return (
    <RuntimeProvider loader={ensureRuntime}>
      <NavChrome {...props} />
    </RuntimeProvider>
  );
}
