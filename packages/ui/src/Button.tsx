import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { useMagneticTarget } from '@ysa/react-integration';
import type { CursorRole } from '@ysa/react-integration';
import { useId } from 'react';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'md' | 'lg';

interface ButtonStyleProps {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  /**
   * Enables magnetic cursor attraction. Disable for `data-magnetic` elements
   * that are bound by the document-level cursor binder instead (static pages).
   */
  readonly magnetic?: boolean;
  /**
   * Semantic cursor role. `cta` gets the full magnetic pull and ring scale;
   * `interactive` (e.g. the copy-email action) uses the calmer role defaults.
   */
  readonly cursorRole?: CursorRole;
  readonly className?: string;
  readonly children?: ReactNode;
}

export type ButtonLinkProps = ButtonStyleProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children'> & {
    readonly href: string;
  };

export type ButtonProps = ButtonStyleProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>;

function buttonClassName(variant: ButtonVariant, size: ButtonSize, className?: string): string {
  return cx('ysa-button', `ysa-button--${variant}`, `ysa-button--${size}`, className);
}

function magneticConfig(id: string, magnetic: boolean, cursorRole: CursorRole) {
  const isCta = cursorRole === 'cta';
  return {
    id: `button-${id}`,
    radius: 26,
    strength: isCta ? 0.16 : 0.12,
    // CTAs keep the larger ring; other roles fall back to the engine's role preset.
    ...(isCta ? { hoverScale: 1.7 } : {}),
    role: cursorRole,
    enabled: magnetic,
  };
}

/** Anchor styled as an action. */
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  magnetic = true,
  cursorRole = 'cta',
  className,
  children,
  href,
  ...rest
}: ButtonLinkProps): ReactNode {
  const id = useId();
  const ref = useMagneticTarget<HTMLAnchorElement>(magneticConfig(id, magnetic, cursorRole));
  return (
    <a ref={ref} href={href} className={buttonClassName(variant, size, className)} {...rest}>
      <span className="ysa-button__label">{children}</span>
    </a>
  );
}

/** Native button with the same visual language as ButtonLink. */
export function Button({
  variant = 'primary',
  size = 'md',
  magnetic = true,
  cursorRole = 'cta',
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps): ReactNode {
  const id = useId();
  const ref = useMagneticTarget<HTMLButtonElement>(magneticConfig(id, magnetic, cursorRole));
  return (
    <button ref={ref} type={type} className={buttonClassName(variant, size, className)} {...rest}>
      <span className="ysa-button__label">{children}</span>
    </button>
  );
}
