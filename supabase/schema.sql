-- YSA STUDIO — settings storage.
-- Run this once in the Supabase SQL editor.

create table if not exists public.site_settings (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

-- Everyone can read the public site settings.
drop policy if exists "site settings are readable" on public.site_settings;
create policy "site settings are readable"
  on public.site_settings
  for select
  using (true);

-- Only signed-in users can write.
drop policy if exists "signed-in users can insert settings" on public.site_settings;
create policy "signed-in users can insert settings"
  on public.site_settings
  for insert
  to authenticated
  with check (true);

drop policy if exists "signed-in users can update settings" on public.site_settings;
create policy "signed-in users can update settings"
  on public.site_settings
  for update
  to authenticated
  using (true)
  with check (true);

-- Keep updated_at current.
create or replace function public.touch_site_settings()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists site_settings_touch on public.site_settings;
create trigger site_settings_touch
  before update on public.site_settings
  for each row
  execute function public.touch_site_settings();
