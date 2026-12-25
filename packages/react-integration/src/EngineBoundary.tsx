import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

export interface EngineBoundaryProps {
  readonly children: ReactNode;
  /** Custom fallback; a function receives the error and a reset callback. */
  readonly fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
  readonly onError?: (error: Error, info: ErrorInfo) => void;
  /** Changing this value clears a caught error (for example the route key). */
  readonly resetKey?: string | number;
}

interface EngineBoundaryState {
  readonly error: Error | null;
}

/**
 * React error boundary (RFC-012). Keeps a crash inside an interactive island
 * from taking down server-rendered content elsewhere on the page.
 */
export class EngineBoundary extends Component<EngineBoundaryProps, EngineBoundaryState> {
  override state: EngineBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): EngineBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  override componentDidUpdate(previous: Readonly<EngineBoundaryProps>): void {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.reset();
    }
  }

  private readonly reset = (): void => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { fallback } = this.props;
    if (typeof fallback === 'function') return fallback(error, this.reset);
    if (fallback !== undefined) return fallback;
    return (
      <div className="ysa-boundary" role="alert">
        <p className="ysa-boundary__title">This section could not be displayed.</p>
        <button type="button" className="ysa-boundary__retry" onClick={this.reset}>
          Try again
        </button>
      </div>
    );
  }
}
