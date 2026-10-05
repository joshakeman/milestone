-- Progress photos and the goal photo. Images live in a private Storage
-- bucket under <owner user id>/...; the app shows them via short-lived
-- signed URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy photos_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy photos_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy photos_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy photos_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  kind text not null check (kind in ('progress','goal')),
  local_date date not null,
  pose text check (pose in ('front','side','back','other')),
  storage_path text not null unique,
  notes text not null default '' check (length(notes) <= 500),
  created_at timestamptz not null default now()
);
create index photos_date_idx on public.photos(campaign_id, kind, local_date desc);

alter table public.photos enable row level security;
create policy owner_access on public.photos for all to authenticated
  using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id));
