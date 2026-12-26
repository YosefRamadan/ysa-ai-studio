import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface SocialLink {
  readonly platform: string;
  readonly label: string;
  readonly href: string;
}

export interface SiteSettings {
  readonly siteUrl?: string;
  readonly contactEmail?: string;
  readonly socials?: readonly SocialLink[];
}

const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

/** True when both Supabase variables are set for this build. */
export const supabaseConfigured = Boolean(supabaseUrl && supabaseKey);

let client: SupabaseClient | null = null;

/** Shared browser client, or null when Supabase is not configured. */
export function getSupabase(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseKey) return null;
  client ??= createClient(supabaseUrl, supabaseKey);
  return client;
}

/** Read the saved settings. Returns null when nothing is saved yet. */
export async function fetchSiteSettings(): Promise<SiteSettings | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('site_settings')
    .select('data')
    .eq('id', 'site')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.data as SiteSettings | undefined) ?? null;
}

/** Replace the saved settings. Requires a signed-in user. */
export async function saveSiteSettings(settings: SiteSettings): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('site_settings')
    .upsert({ id: 'site', data: settings }, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}
