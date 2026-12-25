import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  readonly size?: 'default' | 'narrow' | 'wide';
  readonly children?: ReactNode;
}

/** Horizontal page rhythm: consistent max-width and inline padding. */
export function Container({
  size = 'default',
  className,
  children,
  ...rest
}: ContainerProps): ReactNode {
  return (
    <div
      className={cx('ysa-container', size !== 'default' && `ysa-container--${size}`, className)}
      {...rest}
    >
      {children}
    </div>
  );
}
