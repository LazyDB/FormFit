begin;

-- An unexpired JWT is not sufficient once Auth has revoked its session.
create or replace function public.athlune_owner_open(owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select owner = (select auth.uid()) and (select public.athlune_session_active())
    and exists (select from public.athlune_accounts where owner_id = owner and not deleting);
$$;

alter policy athlune_own_account on public.athlune_accounts
  using (owner_id = (select auth.uid()) and (select public.athlune_session_active()));

alter policy athlune_photo_guard_authenticated on storage.objects
  using (bucket_id <> 'athlune-progress' or
    ((select public.athlune_session_active()) and public.athlune_photo_access(name,false)))
  with check (bucket_id <> 'athlune-progress' or
    ((select public.athlune_session_active()) and public.athlune_photo_access(name,true)));

-- Keep the existing write transactions and RPC signatures. The original
-- implementations execute only behind the public session-checked entry points.
create schema athlune_internal;
revoke all on schema athlune_internal from public,anon,authenticated;

alter function public.athlune_create_profile(text,text) set schema athlune_internal;
alter function public.athlune_push(uuid,jsonb) set schema athlune_internal;
alter function public.athlune_save_onboarding(text,bigint,integer,jsonb) set schema athlune_internal;
alter function public.athlune_finish_onboarding(text,bigint,text,jsonb) set schema athlune_internal;
revoke all on function athlune_internal.athlune_create_profile(text,text),
  athlune_internal.athlune_push(uuid,jsonb),
  athlune_internal.athlune_save_onboarding(text,bigint,integer,jsonb),
  athlune_internal.athlune_finish_onboarding(text,bigint,text,jsonb) from public,anon,authenticated;

create function athlune_internal.require_active_session()
returns void language plpgsql stable set search_path = '' as $$
begin
  if not public.athlune_session_active() then
    raise exception 'Cloud account session is no longer active' using errcode = '42501';
  end if;
end;
$$;
revoke all on function athlune_internal.require_active_session() from public,anon,authenticated;

create function public.athlune_create_profile(origin text, title text)
returns public.athlune_profiles language plpgsql security definer set search_path = '' as $$
begin
  perform athlune_internal.require_active_session();
  return athlune_internal.athlune_create_profile(origin,title);
end;
$$;

create function public.athlune_push(target uuid, changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform athlune_internal.require_active_session();
  return athlune_internal.athlune_push(target,changes);
end;
$$;

create function public.athlune_save_onboarding(origin text, expected bigint, next_step integer, draft jsonb)
returns public.athlune_onboarding language plpgsql security definer set search_path = '' as $$
begin
  perform athlune_internal.require_active_session();
  return athlune_internal.athlune_save_onboarding(origin,expected,next_step,draft);
end;
$$;

create function public.athlune_finish_onboarding(origin text, expected bigint, title text, changes jsonb)
returns public.athlune_profiles language plpgsql security definer set search_path = '' as $$
begin
  perform athlune_internal.require_active_session();
  return athlune_internal.athlune_finish_onboarding(origin,expected,title,changes);
end;
$$;

revoke all on function public.athlune_create_profile(text,text),public.athlune_push(uuid,jsonb),
  public.athlune_save_onboarding(text,bigint,integer,jsonb),
  public.athlune_finish_onboarding(text,bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.athlune_create_profile(text,text),public.athlune_push(uuid,jsonb),
  public.athlune_save_onboarding(text,bigint,integer,jsonb),
  public.athlune_finish_onboarding(text,bigint,text,jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
