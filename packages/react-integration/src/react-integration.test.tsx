// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestPlatform } from '@ysa/platform';
import {
  CursorLayer,
  ENGINE_IDS,
  EngineBoundary,
  RuntimeProvider,
  availableEngineIds,
  bootAppRuntime,
  useMagneticTarget,
  useMotion,
  useNavigation,
  useRuntime,
  useTheme,
} from './index';
import type { AppRuntime } from './index';

const runtimes: AppRuntime[] = [];

async function boot(options: { failPointerQueries?: boolean } = {}) {
  const harness = createTestPlatform();
  if (options.failPointerQueries) {
    const original = harness.platform.mediaQuery.matches.bind(harness.platform.mediaQuery);
    vi.spyOn(harness.platform.mediaQuery, 'matches').mockImplementation((query: string) => {
      if (query.includes('pointer')) throw new Error('pointer query unavailable');
      return original(query);
    });
  }
  const booted = await bootAppRuntime({ platform: harness.platform });
  runtimes.push(booted.runtime);
  return { harness, ...booted };
}

afterEach(async () => {
  cleanup();
  for (const runtime of runtimes.splice(0)) {
    await runtime.kernel.shutdown();
  }
});

describe('bootAppRuntime', () => {
  it('boots the engine graph through the kernel in dependency order', async () => {
    const progress: Array<{ engineId: string; ready: boolean }> = [];
    const harness = createTestPlatform();
    const booted = await bootAppRuntime({
      platform: harness.platform,
      onEngineProgress: (event) => progress.push({ engineId: event.engineId, ready: event.ready }),
    });
    runtimes.push(booted.runtime);

    const order = booted.diagnostics.order;
    expect([...order].sort()).toEqual(
      [
        ENGINE_IDS.state,
        ENGINE_IDS.theme,
        ENGINE_IDS.motion,
        ENGINE_IDS.interaction,
        ENGINE_IDS.cursor,
        ENGINE_IDS.scene,
      ].sort(),
    );
    // Every engine boots after the dependencies it declares.
    expect(order[0]).toBe(ENGINE_IDS.state);
    expect(order.indexOf(ENGINE_IDS.state)).toBeLessThan(order.indexOf(ENGINE_IDS.theme));
    expect(order.indexOf(ENGINE_IDS.state)).toBeLessThan(order.indexOf(ENGINE_IDS.motion));
    expect(order.indexOf(ENGINE_IDS.interaction)).toBeLessThan(order.indexOf(ENGINE_IDS.cursor));
    expect(order.indexOf(ENGINE_IDS.motion)).toBeLessThan(order.indexOf(ENGINE_IDS.cursor));
    expect(order.indexOf(ENGINE_IDS.motion)).toBeLessThan(order.indexOf(ENGINE_IDS.scene));
    expect(availableEngineIds(booted.diagnostics)).toEqual(order);
    expect(progress.filter((event) => event.ready)).toHaveLength(6);
    expect(progress.some((event) => !event.ready)).toBe(false);

    const { runtime } = booted;
    expect(runtime.engines.cursor).not.toBeNull();
    expect(runtime.engines.scene).not.toBeNull();
    expect(runtime.kernel.status).toBe('running');

    // Theme engine initializes the UI store and the DOM root attribute.
    expect(runtime.stores.ui.getState()).toMatchObject({
      theme: 'obsidian',
      resolvedTheme: 'obsidian',
      booted: true,
    });
    expect(harness.dom.attributes.get('data-theme')).toBe('obsidian');

    runtime.engines.theme.toggleTheme();
    expect(harness.dom.attributes.get('data-theme')).toBe('slate');
    expect(runtime.stores.ui.getState().theme).toBe('slate');
    expect(runtime.stores.ui.getState().resolvedTheme).toBe('slate');

    // Accessibility changes in the OS flow into the UI store.
    harness.media.set('(prefers-reduced-motion: reduce)', true);
    expect(runtime.stores.ui.getState().accessibility.reducedMotion).toBe(true);
    expect(runtime.engines.motion.reducedMotion).toBe(true);
  });

  it('isolates a non-critical cursor failure and keeps the runtime usable', async () => {
    const { runtime, harness } = await boot({ failPointerQueries: true });

    expect(runtime.engines.cursor).toBeNull();
    expect(runtime.engines.scene).not.toBeNull();
    expect(runtime.kernel.status).toBe('running');
    expect(runtime.stores.ui.getState().booted).toBe(true);
    expect(harness.dom.attributes.get('data-cursor') ?? null).toBeNull();

    runtime.engines.theme.toggleTheme();
    expect(harness.dom.attributes.get('data-theme')).toBe('slate');
  });
});

describe('RuntimeProvider + hooks', () => {
  it('loads the runtime lazily and binds theme, navigation and motion reactively', async () => {
    const { runtime, harness } = await boot();
    let resolveLoader: (value: AppRuntime) => void = () => undefined;
    const loader = () =>
      new Promise<AppRuntime>((resolve) => {
        resolveLoader = resolve;
      });

    function Probe() {
      const current = useRuntime();
      const theme = useTheme();
      const navigation = useNavigation();
      const motion = useMotion();
      return (
        <div>
          <span data-testid="ready">{String(current !== null)}</span>
          <span data-testid="theme">{theme.resolved}</span>
          <span data-testid="preference">{theme.preference}</span>
          <span data-testid="section">{navigation.state.activeSection}</span>
          <span data-testid="open">{String(navigation.state.open)}</span>
          <span data-testid="reduced">{String(motion.reducedMotion)}</span>
          <button type="button" onClick={theme.toggleTheme}>
            toggle theme
          </button>
          <button type="button" onClick={() => navigation.actions.setActiveSection('work')}>
            jump
          </button>
          <button type="button" onClick={navigation.actions.open}>
            open
          </button>
        </div>
      );
    }

    render(
      <RuntimeProvider loader={loader}>
        <Probe />
      </RuntimeProvider>,
    );

    // SSR / pre-load state: safe defaults, actions are inert.
    expect(screen.getByTestId('ready').textContent).toBe('false');
    expect(screen.getByTestId('theme').textContent).toBe('obsidian');
    fireEvent.click(screen.getByText('toggle theme'));
    expect(harness.dom.attributes.get('data-theme')).toBe('obsidian');

    await act(async () => {
      resolveLoader(runtime);
    });

    await waitFor(() => expect(screen.getByTestId('ready').textContent).toBe('true'));
    expect(screen.getByTestId('theme').textContent).toBe('obsidian');

    await act(async () => {
      fireEvent.click(screen.getByText('toggle theme'));
    });
    expect(screen.getByTestId('theme').textContent).toBe('slate');
    expect(screen.getByTestId('preference').textContent).toBe('slate');
    expect(harness.dom.attributes.get('data-theme')).toBe('slate');

    await act(async () => {
      fireEvent.click(screen.getByText('jump'));
      fireEvent.click(screen.getByText('open'));
    });
    expect(screen.getByTestId('section').textContent).toBe('work');
    expect(screen.getByTestId('open').textContent).toBe('true');
    expect(runtime.stores.navigation.getState()).toMatchObject({
      activeSection: 'work',
      open: true,
    });

    await act(async () => {
      harness.media.set('(prefers-reduced-motion: reduce)', true);
    });
    expect(screen.getByTestId('reduced').textContent).toBe('true');
  });

  it('reports loader failures and keeps rendering children with safe defaults', async () => {
    const onError = vi.fn();
    function Probe() {
      const theme = useTheme();
      return <span data-testid="ready">{String(theme.ready)}</span>;
    }
    render(
      <RuntimeProvider loader={() => Promise.reject(new Error('boot failed'))} onError={onError}>
        <Probe />
      </RuntimeProvider>,
    );
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('ready').textContent).toBe('false');
  });
});

describe('CursorLayer', () => {
  it('writes cursor transforms straight to the DOM from the engine snapshot', async () => {
    const { runtime, harness } = await boot();
    const { container } = render(
      <RuntimeProvider runtime={runtime}>
        <CursorLayer />
      </RuntimeProvider>,
    );
    const ring = container.querySelector<HTMLElement>('.ysa-cursor__ring');
    const dot = container.querySelector<HTMLElement>('.ysa-cursor__dot');
    expect(ring).not.toBeNull();
    expect(dot).not.toBeNull();

    harness.pointer.move(180, 120);
    // Entering the viewport starts the cursor loop; advance one frame so the
    // ring/scale interpolation publishes a fresh snapshot.
    harness.clock.advance(16);

    expect(dot?.style.transform).toContain('translate3d(180px, 120px, 0)');
    expect(ring?.style.transform).toContain('translate3d(');
    expect(ring?.style.transform).toContain('scale(');
    expect(container.querySelector('.ysa-cursor')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders inert without a runtime (SSR / boot failure)', () => {
    const { container } = render(<CursorLayer />);
    expect(container.querySelector('.ysa-cursor')).not.toBeNull();
    expect(container.querySelector<HTMLElement>('.ysa-cursor__dot')?.style.transform).toBe('');
  });
});

describe('useMagneticTarget', () => {
  it('registers and unregisters a magnetic target with the cursor engine', async () => {
    const { runtime } = await boot();
    function Target() {
      const ref = useMagneticTarget<HTMLButtonElement>({
        id: 'test-target',
        radius: 24,
        strength: 0.3,
      });
      return (
        <button ref={ref} type="button">
          Target
        </button>
      );
    }
    const { unmount } = render(
      <RuntimeProvider runtime={runtime}>
        <Target />
      </RuntimeProvider>,
    );
    expect(runtime.engines.cursor?.diagnostics().magneticTargets).toBe(1);
    unmount();
    expect(runtime.engines.cursor?.diagnostics().magneticTargets).toBe(0);
  });
});

describe('EngineBoundary', () => {
  it('renders the fallback when a child crashes and recovers on reset', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let shouldThrow = true;
    function Bomb() {
      if (shouldThrow) throw new Error('island exploded');
      return <p>recovered</p>;
    }
    const onError = vi.fn();
    render(
      <EngineBoundary
        onError={onError}
        fallback={(error, reset) => (
          <div role="alert">
            <span>{error.message}</span>
            <button
              type="button"
              onClick={() => {
                shouldThrow = false;
                reset();
              }}
            >
              retry
            </button>
          </div>
        )}
      >
        <Bomb />
      </EngineBoundary>,
    );
    expect(screen.getByRole('alert').textContent).toContain('island exploded');
    expect(onError).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('retry'));
    expect(screen.getByText('recovered')).toBeTruthy();
    consoleError.mockRestore();
  });

  it('uses an accessible default fallback', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Bomb(): never {
      throw new Error('boom');
    }
    render(
      <EngineBoundary>
        <Bomb />
      </EngineBoundary>,
    );
    expect(screen.getByRole('alert').textContent).toContain('could not be displayed');
    consoleError.mockRestore();
  });
});

describe('hook exports', () => {
  it('supports renderHook usage without a provider', () => {
    const { result } = renderHook(() => {
      const theme = useTheme();
      const navigation = useNavigation();
      return { theme, navigation };
    });
    expect(result.current.theme.ready).toBe(false);
    expect(result.current.theme.resolved).toBe('obsidian');
    expect(result.current.navigation.state.activeSection).toBe('top');
  });
});
