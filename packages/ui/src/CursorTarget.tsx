import type { HTMLAttributes, ReactNode } from 'react';
import { useMagneticTarget } from '@ysa/react-integration';
import type { CursorRole } from '@ysa/react-integration';
import { cx } from './cx';

export interface CursorTargetProps extends HTMLAttributes<HTMLSpanElement> {
  /** Stable id for the magnetic target; generated when omitted. */
  readonly targetId?: string;
  readonly radius?: number;
  readonly strength?: number;
  readonly priority?: number;
  readonly hoverScale?: number;
  /** Semantic cursor role (defaults to the legacy CTA treatment). */
  readonly role?: CursorRole;
  readonly children?: ReactNode;
}

/**
 * Wraps arbitrary content as a magnetic Cursor Engine target (RFC-008 /
 * RFC-013). The element stays a normal inline-flex box, so its rect is
 * measurable and layouts are unaffected.
 */
export function CursorTarget({
  targetId,
  radius,
  strength,
  priority,
  hoverScale,
  role,
  className,
  children,
  ...rest
}: CursorTargetProps): ReactNode {
  const ref = useMagneticTarget<HTMLSpanElement>({
    ...(targetId !== undefined ? { id: targetId } : {}),
    ...(radius !== undefined ? { radius } : {}),
    ...(strength !== undefined ? { strength } : {}),
    ...(priority !== undefined ? { priority } : {}),
    ...(hoverScale !== undefined ? { hoverScale } : {}),
    ...(role !== undefined ? { role } : {}),
  });
  return (
    <span ref={ref} className={cx('ysa-cursor-target', className)} {...rest}>
      {children}
    </span>
  );
}
