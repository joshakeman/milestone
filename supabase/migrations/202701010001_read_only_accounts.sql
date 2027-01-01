-- Read-only accounts, for a public demo login. Accounts listed in
-- read_only_users can read their own data but every write is refused by the
-- database, whichever way it arrives: the app, the REST API, the ingest
-- functions or Storage. They also can't change their password, email or
-- phone, or sign out every other visitor at once.
--
-- To make an account read-only (as the SQL Editor's postgres role):
--   insert into public.read_only_users (user_id)
--   select id from auth.users where email = 'demo@example.com';

create table public.read_only_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
-- No policies: the table isn't visible or writable through the API.
alter table public.read_only_users enable row level security;

create function public.is_read_only() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.read_only_users where user_id = (select auth.uid())
  )
$$;

create function public.refuse_read_only_writes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_read_only() then
    raise exception 'This is a read-only demo, so changes aren''t saved.'
      using errcode = '42501';
  end if;
  return null;
end $$;

-- One statement-level trigger per table, so even an update or delete that
-- matches no rows is refused with a clear message.
do $$
declare t text;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename <> 'read_only_users'
  loop
    execute format(
      'create trigger refuse_read_only_writes before insert or update or delete on public.%I
         for each statement execute function public.refuse_read_only_writes()', t);
  end loop;
end $$;

-- Photo uploads, replacements and deletions go through storage.objects.
create trigger refuse_read_only_writes before insert or update or delete on storage.objects
  for each statement execute function public.refuse_read_only_writes();

-- Sign-in details stay as they are. Changes are quietly undone rather than
-- refused, so a routine update by Supabase Auth (such as recording a sign-in)
-- can never fail.
create function public.keep_read_only_credentials() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.read_only_users where user_id = old.id) then
    new.encrypted_password := old.encrypted_password;
    new.email := old.email;
    new.email_change := old.email_change;
    new.email_change_token_new := old.email_change_token_new;
    new.email_change_token_current := old.email_change_token_current;
    new.phone := old.phone;
    new.phone_change := old.phone_change;
    new.phone_change_token := old.phone_change_token;
    new.raw_user_meta_data := old.raw_user_meta_data;
    new.recovery_token := old.recovery_token;
  end if;
  return new;
end $$;

create trigger keep_read_only_credentials before update on auth.users
  for each row execute function public.keep_read_only_credentials();

-- A shared login has many sessions. Supabase Auth ends every other session
-- when the password changes or someone signs out "everywhere", which would
-- send every other visitor back to the sign-in page. So Auth can't delete an
-- active session of a read-only account: signing out still clears that
-- browser's cookies. Old sessions are removed by public.reset_demo_data().
create function public.keep_read_only_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if session_user = 'supabase_auth_admin'
     and (old.not_after is null or old.not_after > now())
     and exists(select 1 from public.read_only_users where user_id = old.user_id) then
    return null;
  end if;
  return old;
end $$;

create trigger keep_read_only_sessions before delete on auth.sessions
  for each row execute function public.keep_read_only_sessions();
