import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export interface EyebrowProps extends HTMLAttributes<HTMLParagraphElement> {
  readonly children?: ReactNode;
}

/** Small uppercase mono label that introduces a section or block. */
export function Eyebrow({ className, children, ...rest }: EyebrowProps): ReactNode {
  return (
    <p className={cx('ysa-eyebrow', className)} {...rest}>
      <span className="ysa-eyebrow__rule" aria-hidden="true" />
      <span className="ysa-eyebrow__text">{children}</span>
    </p>
  );
}

export type HeadingLevel = 1 | 2 | 3 | 4;
export type HeadingSize = 'display' | 'h1' | 'h2' | 'h3' | 'h4';

const DEFAULT_HEADING_SIZE: Record<HeadingLevel, HeadingSize> = {
  1: 'h1',
  2: 'h2',
  3: 'h3',
  4: 'h4',
};

export interface HeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  readonly level: HeadingLevel;
  readonly size?: HeadingSize;
  readonly balance?: boolean;
  readonly children?: ReactNode;
}

/** Heading with independent semantic level and visual size. */
export function Heading({
  level,
  size,
  balance = true,
  className,
  children,
  ...rest
}: HeadingProps): ReactNode {
  const Tag = `h${level}` as ElementType;
  return (
    <Tag
      className={cx(
        'ysa-heading',
        `ysa-heading--${size ?? DEFAULT_HEADING_SIZE[level]}`,
        balance && 'ysa-heading--balance',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export type TextVariant = 'lead' | 'body' | 'small' | 'meta';

export interface TextProps extends HTMLAttributes<HTMLElement> {
  readonly as?: 'p' | 'span' | 'div' | 'blockquote' | 'figcaption' | 'address';
  readonly variant?: TextVariant;
  readonly muted?: boolean;
  readonly children?: ReactNode;
}

/** Body copy scale. Uses logical, RTL-safe alignment by default. */
export function Text({
  as: Tag = 'p',
  variant = 'body',
  muted = false,
  className,
  children,
  ...rest
}: TextProps): ReactNode {
  return (
    <Tag
      className={cx('ysa-text', `ysa-text--${variant}`, muted && 'ysa-text--muted', className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly tone?: 'neutral' | 'accent' | 'live';
  readonly dot?: boolean;
  readonly children?: ReactNode;
}

/** Compact status/label chip. */
export function Badge({
  tone = 'neutral',
  dot = false,
  className,
  children,
  ...rest
}: BadgeProps): ReactNode {
  return (
    <span className={cx('ysa-badge', `ysa-badge--${tone}`, className)} {...rest}>
      {dot ? <span className="ysa-badge__dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export interface DividerProps extends HTMLAttributes<HTMLHRElement> {
  readonly tone?: 'hairline' | 'strong' | 'accent';
}

/** Horizontal rule built from border tokens. */
export function Divider({ tone = 'hairline', className, ...rest }: DividerProps): ReactNode {
  return <hr className={cx('ysa-divider', `ysa-divider--${tone}`, className)} {...rest} />;
}

export interface VisuallyHiddenProps extends HTMLAttributes<HTMLSpanElement> {
  readonly children?: ReactNode;
}

/** Content available to assistive technology but removed from visual layout. */
export function VisuallyHidden({ className, children, ...rest }: VisuallyHiddenProps): ReactNode {
  return (
    <span className={cx('ysa-visually-hidden', className)} {...rest}>
      {children}
    </span>
  );
}
