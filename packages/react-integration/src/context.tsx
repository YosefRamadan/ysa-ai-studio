import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { AppRuntime } from './runtime';

const RuntimeContext = createContext<AppRuntime | null>(null);

export interface RuntimeProviderProps {
  /** Pre-built runtime (tests, single-root apps, Storybook). */
  readonly runtime?: AppRuntime;
  /**
   * Lazy loader for multi-island Astro pages. The provider renders children
   * immediately with a `null` runtime (matching SSR output) and re-renders
   * once the shared promise resolves. `ensureRuntime` in the app memoizes the
   * promise so every island shares one boot.
   */
  readonly loader?: () => Promise<AppRuntime>;
  readonly onError?: (error: unknown) => void;
  readonly children: ReactNode;
}

/**
 * Provides the booted runtime to the React tree.
 *
 * A single immutable context value is enough for granular re-renders: the
 * value only changes once (null -> runtime), while every stateful hook
 * subscribes to its own engine/store via useSyncExternalStore. Components that
 * never call those hooks are unaffected by state changes elsewhere.
 */
export function RuntimeProvider(props: RuntimeProviderProps): ReactNode {
  const { runtime, loader, onError, children } = props;
  const [loaded, setLoaded] = useState<AppRuntime | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (runtime || !loader || failed) return;
    let cancelled = false;
    loader().then(
      (value) => {
        if (!cancelled) setLoaded(value);
      },
      (error: unknown) => {
        if (cancelled) return;
        setFailed(true);
        onError?.(error);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [runtime, loader, failed, onError]);

  // A runtime passed as a prop always wins (and updates synchronously).
  return <RuntimeContext.Provider value={runtime ?? loaded}>{children}</RuntimeContext.Provider>;
}

/** Returns the booted runtime, or `null` during SSR and before hydration completes. */
export function useRuntime(): AppRuntime | null {
  return useContext(RuntimeContext);
}
