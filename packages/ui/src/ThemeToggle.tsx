import type { ReactNode } from 'react';
import { useTheme } from '@ysa/react-integration';
import { cx } from './cx';
import { Icon } from './Icon';

export interface ThemeToggleLabels {
  readonly groupLabel?: string;
  /** Accessible name while the dark (obsidian) theme is active. */
  readonly toLight: string;
  /** Accessible name while the light (slate) theme is active. */
  readonly toDark: string;
}

export interface ThemeToggleProps {
  readonly labels: ThemeToggleLabels;
  readonly className?: string;
}

/**
 * Theme toggle bound to the Theme Engine through useTheme().
 *
 * The button is server-rendered with both labels and both icons; CSS reveals
 * the one that matches `html[data-theme]`. That keeps the accessible name
 * correct before hydration (the boot script already resolved the theme) and
 * avoids any hydration mismatch. Clicking calls theme.toggleTheme(), which
 * flips `data-theme` on <html> directly — no React re-render of the page.
 */
export function ThemeToggle({ labels, className }: ThemeToggleProps): ReactNode {
  const theme = useTheme();
  return (
    <button
      type="button"
      className={cx('ysa-theme-toggle', className)}
      onClick={theme.toggleTheme}
      title={labels.groupLabel}
      data-ready={theme.ready ? 'true' : 'false'}
      data-cursor-role="interactive"
    >
      <span className="ysa-theme-toggle__icons" aria-hidden="true">
        <Icon name="sun" className="ysa-theme-toggle__icon ysa-theme-toggle__icon--sun" />
        <Icon name="moon" className="ysa-theme-toggle__icon ysa-theme-toggle__icon--moon" />
      </span>
      <span className="ysa-visually-hidden ysa-theme-toggle__label ysa-theme-toggle__label--to-light">
        {labels.toLight}
      </span>
      <span className="ysa-visually-hidden ysa-theme-toggle__label ysa-theme-toggle__label--to-dark">
        {labels.toDark}
      </span>
    </button>
  );
}
