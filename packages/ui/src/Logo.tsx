import type { ReactNode } from 'react';
import { BRAND_GEOMETRY } from '@ysa/design-engine';
import { cx } from './cx';

export interface LogoProps {
  /** Destination of the logo link; omit to render a non-link brand mark. */
  readonly href?: string;
  /** Accessible name of the link. */
  readonly label?: string;
  readonly showWordmark?: boolean;
  readonly className?: string;
}

/**
 * YSA STUDIO brand mark. Geometry comes from @ysa/design-engine (SSOT) so the
 * symbol here, the favicon and the manifest icon can never drift apart.
 */
export function Logo({
  href,
  label = 'YSA STUDIO — home',
  showWordmark = true,
  className,
}: LogoProps): ReactNode {
  const symbol = (
    <svg
      className="ysa-logo__symbol"
      viewBox={BRAND_GEOMETRY.viewBox}
      aria-hidden="true"
      focusable="false"
    >
      {BRAND_GEOMETRY.polygons.map((polygon) => (
        <polygon
          key={polygon.id}
          points={polygon.points}
          className={cx(
            'ysa-logo__polygon',
            polygon.id === 'diagonal-middle' && 'ysa-logo__polygon--accent',
          )}
        />
      ))}
    </svg>
  );

  const content = (
    <>
      {symbol}
      {showWordmark ? (
        <span className="ysa-logo__word" aria-hidden="true">
          YSA <span className="ysa-logo__word-studio">STUDIO</span>
        </span>
      ) : null}
    </>
  );

  if (!href) {
    return (
      <span className={cx('ysa-logo', 'ysa-logo--static', className)} role="img" aria-label={label}>
        {content}
      </span>
    );
  }

  return (
    <a href={href} className={cx('ysa-logo', className)} aria-label={label} data-cursor-role="link">
      {content}
    </a>
  );
}
