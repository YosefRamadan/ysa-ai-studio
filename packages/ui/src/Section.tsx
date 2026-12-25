import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export interface SectionProps extends HTMLAttributes<HTMLElement> {
  readonly id: string;
  /** Id of the heading that names the section (for aria-labelledby). */
  readonly labelledBy?: string;
  readonly tone?: 'default' | 'raised' | 'deep';
  readonly children?: ReactNode;
}

/** Semantic page section with an accessible name and full-bleed surface. */
export function Section({
  id,
  labelledBy,
  tone = 'default',
  className,
  children,
  ...rest
}: SectionProps): ReactNode {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cx('ysa-section', `ysa-section--${tone}`, className)}
      {...rest}
    >
      {children}
    </section>
  );
}
