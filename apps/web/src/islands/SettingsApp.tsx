import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  getSupabase,
  fetchSiteSettings,
  saveSiteSettings,
  supabaseConfigured,
} from '../lib/supabase';
import type { SiteSettings, SocialLink } from '../lib/supabase';

const PLATFORMS = ['linkedin', 'github', 'x', 'instagram', 'youtube', 'website'] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/\S+$/;

type Status = 'idle' | 'saving' | 'saved' | 'error';

function Field({
  label,
  hint,
  children,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <label className="settings-field">
      <span className="settings-field__label">{label}</span>
      {children}
      {hint && <span className="settings-field__hint">{hint}</span>}
    </label>
  );
}

export default function SettingsApp(): ReactNode {
  const supabase = getSupabase();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<SiteSettings>({
    contactEmail: '',
    siteUrl: '',
    socials: [],
  });
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? null);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!email) return;
    void fetchSiteSettings()
      .then((saved) => {
        if (saved) setSettings({ socials: [], ...saved });
      })
      .catch((error: unknown) => {
        setStatus('error');
        setMessage(error instanceof Error ? error.message : 'Could not load settings.');
      });
  }, [email]);

  if (!supabaseConfigured || !supabase) {
    return (
      <div className="settings-card">
        <h1 className="settings-title">Settings</h1>
        <p className="settings-note">
          Supabase is not configured. Add <code>PUBLIC_SUPABASE_URL</code> and{' '}
          <code>PUBLIC_SUPABASE_ANON_KEY</code> to the build environment, then rebuild.
        </p>
      </div>
    );
  }

  if (!ready) return <p className="settings-note">Loading…</p>;

  if (!email) {
    const signIn = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      setAuthError('');
      setBusy(true);
      const form = new FormData(event.currentTarget);
      const { error } = await supabase.auth.signInWithPassword({
        email: String(form.get('email') ?? ''),
        password: String(form.get('password') ?? ''),
      });
      setBusy(false);
      if (error) setAuthError(error.message);
    };

    return (
      <form className="settings-card" onSubmit={(event) => void signIn(event)}>
        <h1 className="settings-title">Settings</h1>
        <p className="settings-note">Sign in with the studio account.</p>
        <Field label="Email">
          <input
            className="settings-input"
            type="email"
            name="email"
            autoComplete="username"
            required
          />
        </Field>
        <Field label="Password">
          <input
            className="settings-input"
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>
        {authError && (
          <p className="settings-error" role="alert">
            {authError}
          </p>
        )}
        <button className="settings-button" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    );
  }

  const updateSocial = (index: number, patch: Partial<SocialLink>): void => {
    setSettings((current) => {
      const socials = [...(current.socials ?? [])];
      socials[index] = { ...socials[index], ...patch } as SocialLink;
      return { ...current, socials };
    });
  };

  const save = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const cleanEmail = settings.contactEmail?.trim() ?? '';
    const cleanUrl = settings.siteUrl?.trim() ?? '';
    const socials = (settings.socials ?? []).filter((social) => social.href.trim());
    if (cleanEmail && !EMAIL_RE.test(cleanEmail)) {
      setStatus('error');
      setMessage('Enter a valid email address.');
      return;
    }
    if (cleanUrl && !URL_RE.test(cleanUrl)) {
      setStatus('error');
      setMessage('Enter a full URL starting with https://');
      return;
    }
    if (socials.some((social) => !URL_RE.test(social.href.trim()))) {
      setStatus('error');
      setMessage('Each social link must start with https://');
      return;
    }
    setStatus('saving');
    setMessage('');
    try {
      await saveSiteSettings({
        contactEmail: cleanEmail,
        siteUrl: cleanUrl,
        socials: socials.map((social) => ({ ...social, href: social.href.trim() })),
      });
      setStatus('saved');
      setMessage('Saved. The public pages update on their next load.');
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Could not save.');
    }
  };

  return (
    <form className="settings-card" onSubmit={(event) => void save(event)}>
      <div className="settings-head">
        <h1 className="settings-title">Settings</h1>
        <button
          className="settings-link"
          type="button"
          onClick={() => void supabase.auth.signOut()}
        >
          Sign out ({email})
        </button>
      </div>

      <Field label="Contact email" hint="Used by every email button, on both languages.">
        <input
          className="settings-input"
          type="email"
          dir="ltr"
          value={settings.contactEmail ?? ''}
          onChange={(event) =>
            setSettings((current) => ({ ...current, contactEmail: event.target.value }))
          }
        />
      </Field>

      <Field
        label="Public site URL"
        hint="Applied on the next build (canonical links and sitemap)."
      >
        <input
          className="settings-input"
          type="url"
          dir="ltr"
          value={settings.siteUrl ?? ''}
          onChange={(event) =>
            setSettings((current) => ({ ...current, siteUrl: event.target.value }))
          }
        />
      </Field>

      <fieldset className="settings-group">
        <legend className="settings-field__label">Social links</legend>
        {(settings.socials ?? []).map((social, index) => (
          <div className="settings-social" key={`${social.platform}-${index}`}>
            <select
              className="settings-input"
              value={social.platform}
              onChange={(event) => updateSocial(index, { platform: event.target.value })}
            >
              {PLATFORMS.map((platform) => (
                <option key={platform} value={platform}>
                  {platform}
                </option>
              ))}
            </select>
            <input
              className="settings-input"
              aria-label="Label"
              value={social.label}
              onChange={(event) => updateSocial(index, { label: event.target.value })}
            />
            <input
              className="settings-input"
              type="url"
              dir="ltr"
              aria-label="URL"
              value={social.href}
              onChange={(event) => updateSocial(index, { href: event.target.value })}
            />
            <button
              className="settings-link"
              type="button"
              onClick={() =>
                setSettings((current) => ({
                  ...current,
                  socials: (current.socials ?? []).filter((_item, at) => at !== index),
                }))
              }
            >
              Remove
            </button>
          </div>
        ))}
        <button
          className="settings-link"
          type="button"
          onClick={() =>
            setSettings((current) => ({
              ...current,
              socials: [
                ...(current.socials ?? []),
                { platform: 'linkedin', label: 'LinkedIn', href: '' },
              ],
            }))
          }
        >
          Add social link
        </button>
      </fieldset>

      {message && (
        <p className={status === 'error' ? 'settings-error' : 'settings-ok'} role="status">
          {message}
        </p>
      )}
      <button className="settings-button" type="submit" disabled={status === 'saving'}>
        {status === 'saving' ? 'Saving…' : 'Save settings'}
      </button>
    </form>
  );
}
