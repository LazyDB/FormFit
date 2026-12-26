begin;

create schema athlune_connect_private;
revoke all on schema athlune_connect_private from public,anon,authenticated;

-- Rollout is an operator action after hosted revocation and deletion acceptance.
create table athlune_connect_private.rollout (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
insert into athlune_connect_private.rollout default values;

create table athlune_connect_private.profiles (
  id uuid primary key default gen_random_uuid(),
  account_id uuid unique not null references auth.users(id) on delete cascade,
  username text unique not null check (username collate "C" ~ '^[a-z][a-z0-9_]{2,23}$'),
  display_name text not null check (char_length(display_name) between 1 and 48),
  avatar text check (avatar in ('ember','bolt','orbit','summit')),
  bio text not null default '' check (char_length(bio) <= 160),
  interests text[] not null default '{}' check (cardinality(interests) <= 5 and
    interests <@ array['Strength','Running','Mobility','Cycling','Walking','Calisthenics','General fitness']::text[]),
  created_at timestamptz not null default now()
);
create index connect_username_prefix on athlune_connect_private.profiles (username collate "C" text_pattern_ops);

create table athlune_connect_private.privacy (
  profile_id uuid primary key references athlune_connect_private.profiles(id) on delete cascade,
  discoverable boolean not null default false,
  requests boolean not null default false,
  show_achievements boolean not null default false,
  show_consistency boolean not null default false,
  activity_sharing boolean not null default false,
  achievements text[] not null default '{}' check (
    achievements <@ array['first-workout','ten-workouts']::text[] and cardinality(achievements) <= 2),
  workouts_28d integer check (workouts_28d >= 0),
  published_at timestamptz
);

-- Pending requests and accepted friendships each have one row per unordered pair.
create table athlune_connect_private.requests (
  sender uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  recipient uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  pair_low uuid generated always as (least(sender, recipient)) stored,
  pair_high uuid generated always as (greatest(sender, recipient)) stored,
  created_at timestamptz not null default now(),
  primary key (pair_low,pair_high),
  check (sender <> recipient)
);
create index connect_requests_outgoing on athlune_connect_private.requests(sender,recipient);
create index connect_requests_incoming on athlune_connect_private.requests(recipient,sender);

create table athlune_connect_private.friends (
  low_id uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  high_id uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (low_id,high_id),
  check (low_id < high_id)
);
create index connect_friends_inverse on athlune_connect_private.friends(high_id,low_id);

create table athlune_connect_private.blocks (
  blocker uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  blocked uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  label_at_block text not null,
  created_at timestamptz not null default now(),
  primary key (blocker,blocked),
  check (blocker <> blocked)
);
create index connect_blocks_inverse on athlune_connect_private.blocks(blocked,blocker);

create table athlune_connect_private.invites (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  digest bytea unique not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '24 hours'),
  used_at timestamptz,
  revoked_at timestamptz
);
create index connect_invites_owner on athlune_connect_private.invites(owner,created_at desc);

create table athlune_connect_private.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  subject uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  reason text not null check (reason in ('harassment','impersonation','inappropriate','spam','other')),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (reporter,subject,reason),
  check (reporter <> subject)
);
create index connect_reports_subject on athlune_connect_private.reports(subject);

create table athlune_connect_private.budgets (
  account_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null,
  minute timestamptz not null,
  used integer not null,
  primary key (account_id,bucket)
);

do $$
declare t text;
begin
  foreach t in array array['rollout','profiles','privacy','requests','friends','blocks','invites','reports','budgets'] loop
    execute format('alter table athlune_connect_private.%I enable row level security', t);
  end loop;
end;
$$;
revoke all on all tables in schema athlune_connect_private from public,anon,authenticated;

create function athlune_connect_private.open_account(person uuid)
returns boolean language sql stable set search_path = '' as $$
  select not exists (select from public.athlune_accounts a where a.owner_id = person and a.deleting);
$$;

create function athlune_connect_private.blocked(a uuid,b uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (select from athlune_connect_private.blocks
    where (blocker,blocked) in ((a,b),(b,a)));
$$;

create function athlune_connect_private.is_friend(a uuid,b uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (select from athlune_connect_private.friends where (low_id,high_id) = (least(a,b),greatest(a,b)));
$$;

create function athlune_connect_private.relationship(a uuid,b uuid)
returns text language sql stable set search_path = '' as $$
  select case
    when athlune_connect_private.is_friend(a,b) then 'friend'
    when r.sender = a then 'outgoing'
    when r.sender = b then 'incoming'
    else 'none'
  end
  from (select 1) seed
  left join athlune_connect_private.requests r on (r.pair_low,r.pair_high) = (least(a,b),greatest(a,b));
$$;

create function athlune_connect_private.visible(a uuid,b uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select from athlune_connect_private.profiles p join athlune_connect_private.privacy v on v.profile_id = p.id
    where p.id = b and athlune_connect_private.open_account(p.account_id)
      and not athlune_connect_private.blocked(a,b)
      and (v.discoverable or athlune_connect_private.relationship(a,b) <> 'none')
  );
$$;

create function athlune_connect_private.card(viewer uuid, target uuid, detail boolean default false)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',p.id,'username',p.username,'display_name',p.display_name,'avatar',p.avatar,
    'relationship',athlune_connect_private.relationship(viewer,p.id),'requests',v.requests)
    || case when detail and athlune_connect_private.is_friend(viewer,p.id) then
      jsonb_build_object('bio',p.bio,'interests',p.interests,
        'achievements',case when v.show_achievements then v.achievements else '{}'::text[] end,
        'workouts_28d',case when v.show_consistency then v.workouts_28d end,
        'published_at',case when v.show_consistency or v.show_achievements then v.published_at end)
      else '{}'::jsonb end
  from athlune_connect_private.profiles p
  join athlune_connect_private.privacy v on v.profile_id = p.id
  where p.id = target and athlune_connect_private.visible(viewer,target);
$$;

create function athlune_connect_private.account_profile(person uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',p.id,'username',p.username,'display_name',p.display_name,
    'avatar',p.avatar,'bio',p.bio,'interests',p.interests,'discoverable',v.discoverable,'requests',v.requests,
    'show_achievements',v.show_achievements,'show_consistency',v.show_consistency,
    'activity_sharing',v.activity_sharing,'achievements',v.achievements,'workouts_28d',v.workouts_28d,
    'published_at',v.published_at)
  from athlune_connect_private.profiles p join athlune_connect_private.privacy v on v.profile_id = p.id
  where p.account_id = person;
$$;

create function athlune_connect_private.username_allowed(candidate text)
returns boolean language sql immutable set search_path = '' as $$
  select candidate collate "C" ~ '^[a-z][a-z0-9_]{2,23}$'
    and candidate !~ '^(athlune|admin|administrator|moderator|support|official|system|root|staff|team)(_|[0-9]|$)'
    and translate(replace(candidate,'_',''),'013457','oieast') !~ '(fuck|shit|bitch|cunt|nigger|nigga|faggot|rape|nazi)';
$$;

create function athlune_connect_private.charge(person uuid, category text, allowance integer)
returns boolean language sql volatile set search_path = '' as $$
  with spend as (
    insert into athlune_connect_private.budgets as b(account_id,bucket,minute,used)
      values(person,category,date_trunc('minute',clock_timestamp()),1)
    on conflict (account_id,bucket) do update set
      minute = excluded.minute, used = case when b.minute = excluded.minute then b.used+1 else 1 end
    where b.minute <> excluded.minute or b.used < allowance
    returning 1
  )
  select exists (select from spend);
$$;

create function athlune_connect_private.pair_lock(a uuid,b uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('athlune-connect:' || least(a,b)::text || ':' || greatest(a,b)::text,0));
  perform from athlune_connect_private.profiles where id in (a,b) order by id for update;
end;
$$;

create function athlune_connect_private.send(a uuid,b uuid,invited boolean default false)
returns boolean language plpgsql set search_path = '' as $$
begin
  if a = b or athlune_connect_private.blocked(a,b) or not exists (
    select from athlune_connect_private.profiles p join athlune_connect_private.privacy v on v.profile_id = p.id
    where p.id = b and athlune_connect_private.open_account(p.account_id) and v.requests and (v.discoverable or invited)
  ) or athlune_connect_private.relationship(a,b) <> 'none' then
    return false;
  end if;
  if (select count(*) from athlune_connect_private.requests where sender = a) >= 100
    or (select count(*) from athlune_connect_private.requests where recipient = b) >= 100 then return false; end if;
  insert into athlune_connect_private.requests(sender,recipient) values(a,b);
  return true;
end;
$$;

create function athlune_connect_private.list_cards(a uuid, mode text, cursor_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  with candidates as (
    select high_id as id from athlune_connect_private.friends where low_id = a and mode = 'friends'
    union all select low_id from athlune_connect_private.friends where high_id = a and mode = 'friends'
    union all select sender from athlune_connect_private.requests where recipient = a and mode = 'incoming'
    union all select recipient from athlune_connect_private.requests where sender = a and mode = 'outgoing'
    union all select blocked from athlune_connect_private.blocks where blocker = a and mode = 'blocked'
  ), batch as (
    select id from candidates
    where (cursor_id is null or id > cursor_id)
      and (mode = 'blocked' or athlune_connect_private.visible(a,id))
    order by id limit 13
  ), mapped as (
    select batch.id, case when mode = 'blocked' then
      jsonb_build_object('id',p.id,'username',b.label_at_block,'display_name',b.label_at_block)
      else athlune_connect_private.card(a,batch.id) end as value
    from batch join athlune_connect_private.profiles p using (id)
    left join athlune_connect_private.blocks b on b.blocker = a and b.blocked = batch.id
    order by batch.id limit 12
  )
  select jsonb_build_object('items',coalesce(jsonb_agg(value order by id),'[]'::jsonb),
    'next',case when (select count(*) from batch) = 13 then (array_agg(id order by id desc))[1] end)
  from mapped;
$$;

create function athlune_connect_private.search(a uuid, query text, cursor_key text, exact boolean)
returns jsonb language sql stable set search_path = '' as $$
  with batch as (
    select p.id,p.username from athlune_connect_private.profiles p
    join athlune_connect_private.privacy v on v.profile_id = p.id
    where p.id <> a and v.discoverable and athlune_connect_private.open_account(p.account_id)
      and not athlune_connect_private.blocked(a,p.id)
      and (case when exact then p.username = query else p.username collate "C" like
        replace(query,'_',chr(92)||'_') || '%' end)
      and p.username collate "C" > cursor_key
    order by p.username collate "C" limit 13
  ), mapped as (
    select username,athlune_connect_private.card(a,id) as value from batch order by username collate "C" limit 12
  )
  select jsonb_build_object('items',coalesce(jsonb_agg(value order by username collate "C"),'[]'::jsonb),
    'next',case when (select count(*) from batch) = 13 then max(username collate "C") end)
  from mapped;
$$;

create function athlune_connect_private.save_profile(person uuid, request jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  handle text := lower(btrim(request->>'username') collate "C");
  label text := btrim(request->>'display_name');
  selected_avatar text := nullif(request->>'avatar','');
  about text := btrim(coalesce(request->>'bio',''));
  tags text[];
  social_id uuid;
begin
  if handle is null or not athlune_connect_private.username_allowed(handle) then
    return jsonb_build_object('error','invalid_username');
  end if;
  if label is null or char_length(label) not between 1 and 48 or char_length(about) > 160
    or length(label || about) <> length(regexp_replace(label || about,'[[:cntrl:]]','','g'))
    or (selected_avatar is not null and selected_avatar not in ('ember','bolt','orbit','summit'))
    or jsonb_typeof(coalesce(request->'interests','[]'::jsonb)) <> 'array' then
    return jsonb_build_object('error','invalid_profile');
  end if;
  select array(select distinct value from jsonb_array_elements_text(coalesce(request->'interests','[]'::jsonb)) order by value) into tags;
  if not (tags <@ array['Strength','Running','Mobility','Cycling','Walking','Calisthenics','General fitness']::text[])
    or cardinality(tags) > 5 then return jsonb_build_object('error','invalid_profile'); end if;
  begin
    insert into athlune_connect_private.profiles(account_id,username,display_name,avatar,bio,interests)
      values(person,handle,label,selected_avatar,about,tags)
    on conflict (account_id) do update set username = excluded.username,
      display_name = excluded.display_name, avatar = excluded.avatar, bio = excluded.bio, interests = excluded.interests
    returning id into social_id;
  exception when unique_violation then
    return jsonb_build_object('error','username_taken');
  end;
  insert into athlune_connect_private.privacy(profile_id) values(social_id) on conflict do nothing;
  return jsonb_build_object('profile',athlune_connect_private.account_profile(person));
end;
$$;

-- Publish only bounded, explicitly selected summaries of completed Athlune
-- workouts in one owned cloud profile. There is no read of Health Connect data,
-- notes, nutrition, measurements, Adventure state or cumulative XP.
create function athlune_connect_private.save_privacy(person uuid, a uuid, request jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  metric_profile uuid;
  stats boolean := request->'show_consistency' = 'true'::jsonb;
  badges boolean := request->'show_achievements' = 'true'::jsonb;
  requested text[];
  approved text[] := '{}';
  previous athlune_connect_private.privacy;
  published timestamptz;
  total integer;
  recent integer;
begin
  if jsonb_typeof(coalesce(request->'achievements','[]'::jsonb)) <> 'array' then
    return jsonb_build_object('error','invalid_privacy');
  end if;
  select array(select distinct value from jsonb_array_elements_text(coalesce(request->'achievements','[]'::jsonb)) order by value) into requested;
  if not (requested <@ array['first-workout','ten-workouts']::text[]) then
    return jsonb_build_object('error','invalid_privacy');
  end if;
  perform from athlune_connect_private.profiles where id = a for update;
  if stats or badges then
    metric_profile := nullif(request->>'fitness_profile','')::uuid;
    if metric_profile is null then
      -- Privacy can still be tightened from a device with no synced profile.
      select * into strict previous from athlune_connect_private.privacy where profile_id = a;
      if (stats and not previous.show_consistency) or
        (badges and (not previous.show_achievements or not requested <@ previous.achievements)) then
        return jsonb_build_object('error','cloud_profile_required');
      end if;
      if badges then approved := requested; end if;
      recent := previous.workouts_28d;
      published := previous.published_at;
    elsif not exists (select from public.athlune_profiles p where p.id = metric_profile and p.owner_id = person) then
      return jsonb_build_object('error','cloud_profile_required');
    else
      select count(*),count(*) filter (where w.payload->>'date' between
        to_char(current_date-27,'YYYY-MM-DD') and to_char(current_date,'YYYY-MM-DD'))
      into total,recent from public.athlune_records w
      where w.profile_id = metric_profile and w.owner_id = person and w.kind = 'workout' and not w.deleted
        and exists (select from public.athlune_records ex join public.athlune_records s
          on s.profile_id = ex.profile_id and s.parent_kind = 'exercise' and s.parent_id = ex.record_id and s.kind = 'set'
          where ex.profile_id = w.profile_id and ex.parent_kind = 'workout' and ex.parent_id = w.record_id and ex.kind = 'exercise'
            and not ex.deleted and not s.deleted and s.payload->'done' = 'true'::jsonb);
      if badges and total >= 1 and 'first-workout' = any(requested) then approved := array_append(approved,'first-workout'); end if;
      if badges and total >= 10 and 'ten-workouts' = any(requested) then approved := array_append(approved,'ten-workouts'); end if;
      published := now();
    end if;
  end if;
  update athlune_connect_private.privacy set discoverable = coalesce(request->'discoverable' = 'true'::jsonb,false),
    requests = coalesce(request->'requests' = 'true'::jsonb,false), show_achievements = coalesce(badges,false),
    show_consistency = coalesce(stats,false), activity_sharing = coalesce(request->'activity_sharing' = 'true'::jsonb,false),
    achievements = approved, workouts_28d = case when stats then recent end,
    published_at = published
  where profile_id = a;
  return jsonb_build_object('profile',athlune_connect_private.account_profile(person));
end;
$$;

create function athlune_connect_private.owner_export(person uuid,a uuid)
returns jsonb language sql stable set search_path = '' as $$
  select case when a is null then null else jsonb_build_object(
    'profile',athlune_connect_private.account_profile(person),
    'friends',coalesce((select jsonb_agg(jsonb_build_object('id',case when f.low_id = a then f.high_id else f.low_id end,'created_at',f.created_at))
      from athlune_connect_private.friends f where a in (f.low_id,f.high_id)),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',case when r.sender = a then r.recipient else r.sender end,
      'direction',case when r.sender = a then 'outgoing' else 'incoming' end,'created_at',r.created_at))
      from athlune_connect_private.requests r where a in (r.sender,r.recipient)),'[]'::jsonb),
    'blocked',coalesce((select jsonb_agg(jsonb_build_object('id',b.blocked,'created_at',b.created_at))
      from athlune_connect_private.blocks b where b.blocker = a),'[]'::jsonb),
    'invites',coalesce((select jsonb_agg(to_jsonb(i)-'digest'-'owner') from athlune_connect_private.invites i where i.owner = a),'[]'::jsonb),
    'reports',coalesce((select jsonb_agg(to_jsonb(r)-'reporter') from athlune_connect_private.reports r where r.reporter = a),'[]'::jsonb)
  ) end;
$$;

create function public.athlune_connect(action text, params jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  a uuid;
  b uuid;
  low_id_value uuid;
  high_id_value uuid;
  code text;
  invitation athlune_connect_private.invites;
  query text;
  result jsonb;
  affected integer;
begin
  perform athlune_internal.require_active_session();
  if person is null or auth.jwt()->'is_anonymous' = 'true'::jsonb or not athlune_connect_private.open_account(person) then
    raise exception 'Connect account unavailable' using errcode = '42501';
  end if;
  if params is null or jsonb_typeof(params) <> 'object' or octet_length(params::text) > 4096 then
    return jsonb_build_object('error','invalid_request');
  end if;
  select id into a from athlune_connect_private.profiles where account_id = person;
  if action = 'export' then
    return jsonb_build_object('connect',athlune_connect_private.owner_export(person,a));
  end if;
  if action = 'leave' then
    delete from athlune_connect_private.profiles where id = a;
    return jsonb_build_object('ok',true);
  end if;
  if (select enabled from athlune_connect_private.rollout where singleton) is distinct from true then
    return jsonb_build_object('error','connect_unavailable');
  end if;
  if action = 'me' then
    return jsonb_build_object('profile',athlune_connect_private.account_profile(person));
  end if;
  if not athlune_connect_private.charge(person,
    case when action = 'search' then 'search' when action in ('friends','incoming','outgoing','blocked','profile','invites') then 'read' else 'write' end,
    case when action = 'search' then 15 when action in ('friends','incoming','outgoing','blocked','profile','invites') then 60 else 25 end) then
    return jsonb_build_object('error','rate_limited');
  end if;
  if action = 'save_profile' then return athlune_connect_private.save_profile(person,params); end if;
  if a is null then return jsonb_build_object('error','profile_required'); end if;
  if action = 'save_privacy' then return athlune_connect_private.save_privacy(person,a,params); end if;
  if action = 'search' then
    query := lower(btrim(coalesce(params->>'query','')) collate "C");
    if query collate "C" !~ '^[a-z][a-z0-9_]{2,23}$' or coalesce(params->>'after','') collate "C" !~ '^[a-z0-9_]{0,24}$' then
      return jsonb_build_object('items','[]'::jsonb,'next',null);
    end if;
    return athlune_connect_private.search(a,query,coalesce(params->>'after',''),coalesce(params->'exact' = 'true'::jsonb,false));
  end if;
  if action in ('friends','incoming','outgoing','blocked') then
    return athlune_connect_private.list_cards(a,action,(params->>'after')::uuid);
  end if;
  if action = 'invites' then
    select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'expires_at',i.expires_at) order by i.created_at desc),'[]'::jsonb) into result
    from athlune_connect_private.invites i where i.owner = a and i.used_at is null and i.revoked_at is null and i.expires_at > now();
    return jsonb_build_object('invites',result);
  end if;
  if action = 'create_invite' then
    perform from athlune_connect_private.profiles where id = a for update;
    if not exists (select from athlune_connect_private.privacy where profile_id = a and requests) then
      return jsonb_build_object('error','requests_disabled');
    end if;
    if (select count(*) from athlune_connect_private.invites where owner = a and created_at > now()-interval '24 hours') >= 10 then
      return jsonb_build_object('error','invite_limit');
    end if;
    delete from athlune_connect_private.invites where owner = a and expires_at <= now()-interval '7 days';
    code := replace(gen_random_uuid()::text,'-','');
    insert into athlune_connect_private.invites(owner,digest) values(a,sha256(convert_to(code,'UTF8')))
      returning * into invitation;
    return jsonb_build_object('id',invitation.id,'code',code,'expires_at',invitation.expires_at);
  end if;
  if action = 'revoke_invite' then
    update athlune_connect_private.invites set revoked_at = now()
      where id = (params->>'id')::uuid and owner = a and used_at is null and revoked_at is null;
    return jsonb_build_object('ok',true);
  end if;
  if action = 'redeem_invite' then
    code := lower(btrim(coalesce(params->>'code','')));
    if code !~ '^[a-f0-9]{32}$' then return jsonb_build_object('error','invite_unavailable'); end if;
    select * into invitation from athlune_connect_private.invites
      where digest = sha256(convert_to(code,'UTF8'));
    if not found or invitation.owner = a then return jsonb_build_object('error','invite_unavailable'); end if;
    perform athlune_connect_private.pair_lock(a,invitation.owner);
    select * into invitation from athlune_connect_private.invites
      where id = invitation.id and revoked_at is null and used_at is null and expires_at > now() for update;
    if not found or not athlune_connect_private.send(a,invitation.owner,true) then
      return jsonb_build_object('error','invite_unavailable');
    end if;
    update athlune_connect_private.invites set used_at = now() where id = invitation.id;
    return jsonb_build_object('ok',true);
  end if;
  if action not in ('profile','send','accept','decline','cancel','remove','block','unblock','report') then
    return jsonb_build_object('error','invalid_request');
  end if;
  b := (params->>'id')::uuid;
  if b is null or b = a then return jsonb_build_object('error','profile_unavailable'); end if;
  if action = 'profile' then
    result := athlune_connect_private.card(a,b,true);
    return case when result is null then jsonb_build_object('error','profile_unavailable') else jsonb_build_object('profile',result) end;
  end if;
  perform athlune_connect_private.pair_lock(a,b);
  low_id_value := least(a,b);
  high_id_value := greatest(a,b);
  if action = 'unblock' then
    delete from athlune_connect_private.blocks where blocker = a and blocked = b;
    return jsonb_build_object('ok',true);
  end if;
  if not athlune_connect_private.visible(a,b) then return jsonb_build_object('error','profile_unavailable'); end if;
  if action = 'block' then
    insert into athlune_connect_private.blocks(blocker,blocked,label_at_block)
      select a,p.id,p.username from athlune_connect_private.profiles p where p.id = b on conflict do nothing;
    delete from athlune_connect_private.requests where (pair_low,pair_high) = (low_id_value,high_id_value);
    delete from athlune_connect_private.friends where (low_id,high_id) = (low_id_value,high_id_value);
    return jsonb_build_object('ok',true);
  end if;
  if action = 'report' then
    if params->>'reason' is null or params->>'reason' not in ('harassment','impersonation','inappropriate','spam','other')
      or char_length(coalesce(params->>'note','')) > 500 then return jsonb_build_object('error','invalid_report'); end if;
    insert into athlune_connect_private.reports(reporter,subject,reason,note)
      values(a,b,params->>'reason',btrim(coalesce(params->>'note','')))
      on conflict (reporter,subject,reason) do nothing returning id into low_id_value;
    if low_id_value is null then
      select id into low_id_value from athlune_connect_private.reports
        where reporter = a and subject = b and reason = params->>'reason';
    end if;
    return jsonb_build_object('receipt',low_id_value);
  end if;
  if action = 'send' then
    if not athlune_connect_private.send(a,b) then return jsonb_build_object('error','request_unavailable'); end if;
    return jsonb_build_object('ok',true);
  end if;
  if action = 'remove' then
    delete from athlune_connect_private.friends where (low_id,high_id) = (low_id_value,high_id_value);
    return jsonb_build_object('ok',true);
  end if;
  if action = 'cancel' then
    delete from athlune_connect_private.requests where sender = a and recipient = b;
  else
    delete from athlune_connect_private.requests where sender = b and recipient = a;
  end if;
  get diagnostics affected = row_count;
  if affected = 0 then return jsonb_build_object('error','request_unavailable'); end if;
  if action = 'accept' then
    insert into athlune_connect_private.friends(low_id,high_id) values(low_id_value,high_id_value) on conflict do nothing;
  end if;
  return jsonb_build_object('ok',true);
end;
$$;

revoke all on all functions in schema athlune_connect_private from public,anon,authenticated;
revoke all on function public.athlune_connect(text,jsonb) from public,anon,authenticated;
grant execute on function public.athlune_connect(text,jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
