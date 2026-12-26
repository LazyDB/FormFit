create table public.athlune_legal_acceptances (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  privacy_document text not null,
  privacy_version text not null,
  terms_document text not null,
  terms_version text not null,
  accepted_at timestamptz not null default clock_timestamp()
);

alter table public.athlune_legal_acceptances enable row level security;
revoke all on public.athlune_legal_acceptances from public, anon, authenticated;
grant select on public.athlune_legal_acceptances to authenticated, service_role;
create policy athlune_read_own_legal_acceptance on public.athlune_legal_acceptances
  for select to authenticated using (owner_id = (select auth.uid()) and (select public.athlune_session_active()));

-- Copy registration metadata once, using the database clock. Later edits to
-- Supabase Auth user_metadata cannot change the receipt.
create function public.athlune_capture_legal_acceptance()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  privacy_url text := new.raw_user_meta_data->>'privacy_document';
  terms_url text := new.raw_user_meta_data->>'terms_document';
  privacy_rev text := new.raw_user_meta_data->>'privacy_version';
  terms_rev text := new.raw_user_meta_data->>'terms_version';
begin
  -- Service provisioning and earlier clients may omit the versioned fields.
  if nullif(new.raw_user_meta_data->>'terms_acknowledged_at','') is not null
     and length(privacy_url) <= 2048 and length(terms_url) <= 2048 and privacy_url <> terms_url
     and (
       (privacy_rev ~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$' and terms_rev ~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$'
        and privacy_url ~ '^https://' and terms_url ~ '^https://')
       or
       (privacy_rev = 'draft-3.0.2' and terms_rev = 'draft-3.0.2'
        and privacy_url ~ '^https?://(127\.0\.0\.1|localhost):[0-9]+/'
        and terms_url ~ '^https?://(127\.0\.0\.1|localhost):[0-9]+/')
     )
  then
    insert into public.athlune_legal_acceptances(owner_id, privacy_document, privacy_version, terms_document, terms_version)
      values (new.id, privacy_url, privacy_rev, terms_url, terms_rev);
  end if;
  return new;
end;
$$;

revoke all on function public.athlune_capture_legal_acceptance() from public, anon, authenticated;
create trigger athlune_capture_legal_acceptance after insert on auth.users
  for each row execute function public.athlune_capture_legal_acceptance();
