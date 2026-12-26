import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ContactContent } from '@ysa/content';
import { RuntimeProvider } from '@ysa/react-integration';
import { Button, Icon } from '@ysa/ui';
import { ensureRuntime } from '../experience/bootstrap';
import { copyTextToClipboard } from '../lib/clipboard';

type CopyStatus = 'idle' | 'copied' | 'failed';

export interface ContactActionsProps {
  readonly email: string;
  readonly labels: Pick<ContactContent, 'copyEmail' | 'copied' | 'copyFailed'>;
}

function ContactCopy({ email: initialEmail, labels }: ContactActionsProps): ReactNode {
  const [email, setEmail] = useState(initialEmail);
  const [status, setStatus] = useState<CopyStatus>('idle');
  const timerRef = useRef<number | undefined>(undefined);

  // Settings saved in /sec/settings replace the build-time email.
  useEffect(() => {
    const onSettings = (event: Event): void => {
      const next = (event as CustomEvent<{ contactEmail?: string }>).detail?.contactEmail;
      if (next) setEmail(next);
    };
    window.addEventListener('ysa:settings', onSettings);
    return () => window.removeEventListener('ysa:settings', onSettings);
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = async (): Promise<void> => {
    const ok = await copyTextToClipboard(email);
    setStatus(ok ? 'copied' : 'failed');
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    if (ok) {
      timerRef.current = window.setTimeout(() => setStatus('idle'), 2400);
    }
  };

  const statusMessage =
    status === 'copied' ? labels.copied : status === 'failed' ? labels.copyFailed : '';

  return (
    <div className="contact-actions" data-copy-status={status}>
      <Button
        variant="secondary"
        size="md"
        cursorRole="interactive"
        className="contact-actions__button"
        aria-describedby="contact-copy-status"
        onClick={() => {
          void handleCopy();
        }}
      >
        <span className="contact-actions__icon" aria-hidden="true">
          <Icon name={status === 'copied' ? 'check' : 'copy'} />
        </span>
        <span>{labels.copyEmail}</span>
      </Button>
      <p
        id="contact-copy-status"
        className="contact-actions__status"
        role="status"
        aria-live="polite"
        data-tone={status === 'failed' ? 'danger' : 'success'}
      >
        {statusMessage}
      </p>
    </div>
  );
}

/** Copy-email action for the contact section (works with or without the runtime). */
export default function ContactActions(props: ContactActionsProps): ReactNode {
  return (
    <RuntimeProvider loader={ensureRuntime}>
      <ContactCopy {...props} />
    </RuntimeProvider>
  );
}
