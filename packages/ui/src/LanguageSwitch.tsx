import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

export interface LanguageSwitchProps {
  readonly href: string;
  /** BCP 47 tag of the target language (sets lang + hrefLang + lang of the label). */
  readonly lang: string;
  /** Accessible name, written in the current page language. */
  readonly label: string;
  /** Visible label, written in the target language (e.g. "العربية"). */
  readonly children: ReactNode;
  readonly className?: string;
}

/** Link to the same page in the other language. Plain anchor: works without JS. */
export function LanguageSwitch({
  href,
  lang,
  label,
  children,
  className,
}: LanguageSwitchProps): ReactNode {
  return (
    <a
      href={href}
      hrefLang={lang}
      lang={lang}
      aria-label={label}
      className={cx('ysa-lang-switch', className)}
      data-cursor-role="link"
    >
      <Icon name="globe" className="ysa-lang-switch__icon" />
      <span className="ysa-lang-switch__label" lang={lang}>
        {children}
      </span>
    </a>
  );
}
