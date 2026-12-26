begin;

-- A valid access JWT can outlive sign-out or administrative session revocation.
create function public.athlune_session_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select from auth.sessions session
    where session.user_id = (select auth.uid())
      and session.id::text = (select auth.jwt()->>'session_id')
      and (session.not_after is null or session.not_after > now())
  );
$$;
revoke all on function public.athlune_session_active() from public,anon,authenticated;
grant execute on function public.athlune_session_active() to authenticated;

create table public.athlune_onboarding (
  owner_id uuid primary key references public.athlune_accounts(owner_id) on delete cascade,
  origin_key text not null check (length(origin_key) between 1 and 128),
  step integer not null check (step between 0 and 2),
  answers jsonb not null,
  revision bigint not null check (revision between 1 and 9007199254740991),
  completed_profile uuid,
  foreign key (completed_profile,owner_id) references public.athlune_profiles(id,owner_id) on delete cascade,
  check (public.athlune_valid_payload('profile', answers || jsonb_build_object('name','draft')))
);

alter table public.athlune_onboarding enable row level security;
create policy athlune_read_own_onboarding on public.athlune_onboarding for select to authenticated
  using (public.athlune_owner_open(owner_id));
revoke all on public.athlune_onboarding from public,anon,authenticated;
grant select on public.athlune_onboarding to authenticated;

create function public.athlune_save_onboarding(origin text, expected bigint, next_step integer, draft jsonb)
returns public.athlune_onboarding language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); state public.athlune_onboarding;
begin
  if owner is null then raise exception 'Account required' using errcode = '42501'; end if;
  insert into public.athlune_accounts(owner_id) values(owner) on conflict do nothing;
  perform from public.athlune_accounts where owner_id = owner and not deleting for update;
  if not found then raise exception 'Account unavailable' using errcode = '42501'; end if;
  select * into state from public.athlune_onboarding where owner_id = owner;
  if state.completed_profile is not null then
    raise exception 'Profile already exists' using errcode = 'P0001';
  end if;
  if exists (select from public.athlune_profiles where owner_id = owner) then
    raise exception 'An existing profile must be resolved first' using errcode = 'P0001';
  end if;
  if expected is distinct from coalesce(state.revision,0) or
    (state.origin_key is not null and state.origin_key is distinct from origin) then
    raise exception 'Onboarding changed' using errcode = '40001';
  end if;
  if draft is null or jsonb_typeof(draft) <> 'object' or octet_length(draft::text) > 8192 or
    (draft ? 'name' and jsonb_typeof(draft->'name') <> 'string') then
    raise exception 'Invalid onboarding answers' using errcode = '22023';
  end if;
  insert into public.athlune_onboarding(owner_id,origin_key,step,answers,revision)
    values(owner,origin,next_step,draft,coalesce(state.revision,0)+1)
    on conflict (owner_id) do update set step = excluded.step, answers = excluded.answers, revision = excluded.revision
    returning * into state;
  return state;
end;
$$;

create function public.athlune_finish_onboarding(origin text, expected bigint, title text, changes jsonb)
returns public.athlune_profiles language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); state public.athlune_onboarding; profile public.athlune_profiles; result jsonb;
begin
  perform from public.athlune_accounts where owner_id = owner and not deleting for update;
  if not found then raise exception 'Account unavailable' using errcode = '42501'; end if;
  select * into state from public.athlune_onboarding where owner_id = owner;
  if not found or state.origin_key is distinct from origin then
    raise exception 'Onboarding is unavailable' using errcode = 'P0001';
  end if;
  if state.completed_profile is not null then
    select * into strict profile from public.athlune_profiles where id = state.completed_profile and owner_id = owner;
    return profile;
  end if;
  if expected is distinct from state.revision or state.step <> 2 then
    raise exception 'Onboarding changed' using errcode = '40001';
  end if;
  if exists (select from public.athlune_profiles where owner_id = owner) then
    raise exception 'An existing profile must be resolved first' using errcode = 'P0001';
  end if;
  if changes is null or jsonb_typeof(changes) <> 'array' or not exists (
    select from jsonb_array_elements(changes) as item
      where item->>'kind' = 'profile' and item->'payload' = state.answers and item->>'deleted' = 'false'
  ) then raise exception 'Onboarding profile is incomplete' using errcode = '22023'; end if;
  select * into profile from public.athlune_create_profile(origin,title);
  result := public.athlune_push(profile.id,changes);
  if exists (select from jsonb_array_elements(result) as reply where reply->>'status' <> 'accepted') then
    raise exception 'Onboarding could not create the programme' using errcode = '22023';
  end if;
  update public.athlune_onboarding set completed_profile = profile.id, answers = '{}'::jsonb where owner_id = owner;
  select * into strict profile from public.athlune_profiles where id = profile.id and owner_id = owner;
  return profile;
end;
$$;

revoke all on function public.athlune_save_onboarding(text,bigint,integer,jsonb),
  public.athlune_finish_onboarding(text,bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.athlune_save_onboarding(text,bigint,integer,jsonb),
  public.athlune_finish_onboarding(text,bigint,text,jsonb) to authenticated;

commit;
