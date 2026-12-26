begin;

create schema athlune_training_private;
revoke all on schema athlune_training_private from public,anon,authenticated;

create table athlune_training_private.rollout (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into athlune_training_private.rollout default values;

create table athlune_training_private.catalog (id text primary key);
-- Stable exercise IDs from the bundled catalogue. No media or user assets.
insert into athlune_training_private.catalog values
  ('legpress'),
  ('chestpress'),
  ('pulldown'),
  ('row'),
  ('shoulderpress'),
  ('legcurl'),
  ('chairsquat'),
  ('wallpush'),
  ('inclinepush'),
  ('kneepush'),
  ('pushup'),
  ('plank'),
  ('deadbug'),
  ('bridge'),
  ('dbrow'),
  ('dbpress'),
  ('dbbench'),
  ('goblet'),
  ('rdl'),
  ('lateral'),
  ('curl'),
  ('triceps'),
  ('bandrow'),
  ('bandcurl'),
  ('stepup'),
  ('calf'),
  ('walk'),
  ('bike'),
  ('sideplank'),
  ('squat'),
  ('bench'),
  ('deadlift'),
  ('pullup'),
  ('stretch'),
  ('split'),
  ('fullplank'),
  ('hack-squat'),
  ('belt-squat'),
  ('leg-extension'),
  ('lying-leg-curl'),
  ('standing-leg-curl'),
  ('hip-abductor'),
  ('hip-adductor'),
  ('machine-hip-thrust'),
  ('machine-standing-calf'),
  ('seated-calf'),
  ('pec-deck'),
  ('reverse-pec-deck'),
  ('machine-incline-press'),
  ('machine-high-row'),
  ('machine-preacher-curl'),
  ('assisted-dip'),
  ('machine-crunch'),
  ('elliptical'),
  ('treadmill-walk'),
  ('recumbent-bike'),
  ('rower'),
  ('stairmill'),
  ('db-floor-press'),
  ('db-incline-press'),
  ('db-fly'),
  ('db-neutral-press'),
  ('db-standing-press'),
  ('db-reverse-fly'),
  ('db-chest-supported-row'),
  ('db-hammer-curl'),
  ('db-incline-curl'),
  ('db-triceps-extension'),
  ('db-triceps-kickback'),
  ('db-split-squat'),
  ('db-reverse-lunge'),
  ('db-step-up'),
  ('db-single-leg-rdl'),
  ('db-suitcase-carry'),
  ('db-farmer-carry'),
  ('db-shrug'),
  ('db-pullover'),
  ('db-sumo-squat'),
  ('barbell-front-squat'),
  ('barbell-box-squat'),
  ('barbell-rdl'),
  ('barbell-sumo-deadlift'),
  ('barbell-hip-thrust'),
  ('barbell-overhead-press'),
  ('barbell-incline-bench'),
  ('barbell-close-bench'),
  ('barbell-bent-row'),
  ('barbell-curl'),
  ('barbell-reverse-curl'),
  ('barbell-good-morning'),
  ('barbell-shrug'),
  ('barbell-calf-raise'),
  ('cable-single-row'),
  ('cable-high-to-low-fly'),
  ('cable-low-to-high-fly'),
  ('cable-standing-press'),
  ('cable-face-pull'),
  ('cable-lateral-raise'),
  ('cable-straight-pulldown'),
  ('cable-kneeling-pulldown'),
  ('cable-curl'),
  ('cable-rope-hammer'),
  ('cable-overhead-triceps'),
  ('cable-pull-through'),
  ('cable-kickback'),
  ('cable-hip-abduction'),
  ('cable-pallof'),
  ('cable-wood-chop'),
  ('cable-crunch'),
  ('counter-sit-to-stand'),
  ('wall-push-hold'),
  ('close-incline-push'),
  ('decline-push'),
  ('body-reverse-lunge'),
  ('body-lateral-lunge'),
  ('body-wall-sit'),
  ('single-leg-bridge'),
  ('quadruped-hip-extension'),
  ('bird-dog'),
  ('heel-slide'),
  ('curl-up'),
  ('reverse-crunch'),
  ('high-plank'),
  ('full-side-plank'),
  ('plank-shoulder-tap'),
  ('prone-t'),
  ('side-lying-abduction'),
  ('side-lying-adduction'),
  ('single-leg-calf'),
  ('toe-raise'),
  ('march'),
  ('step-touch'),
  ('band-squat'),
  ('band-good-morning'),
  ('band-pull-apart'),
  ('band-chest-press'),
  ('band-lat-pulldown'),
  ('band-external-rotation'),
  ('band-overhead-press'),
  ('band-triceps'),
  ('band-lateral-walk'),
  ('band-clamshell'),
  ('band-pallof'),
  ('band-shrug'),
  ('band-ankle-flexion'),
  ('band-bridge'),
  ('ankle-wall-rock'),
  ('open-book'),
  ('cat-cow'),
  ('hip-flexor-rock'),
  ('adductor-rock'),
  ('seated-hip-switch'),
  ('wall-slide'),
  ('scapular-wall-push'),
  ('supported-calf-stretch'),
  ('supine-hamstring-stretch'),
  ('supine-figure-four'),
  ('thoracic-chair-extension'),
  ('wrist-rock'),
  ('quadruped-thread-needle'),
  ('standing-hip-hinge'),
  ('seated-march'),
  ('band-seated-row'),
  ('body-inverted-row'),
  ('machine-back-extension'),
  ('barbell-floor-press'),
  ('cable-front-raise'),
  ('db-heel-elevated-squat'),
  ('db-seated-wrist-curl'),
  ('incline-treadmill-walk'),
  ('walk-jog');

create table athlune_training_private.programmes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  operation uuid not null,
  purpose text not null check (purpose in ('share','session')),
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique(owner,operation)
);
create table athlune_training_private.invitations (
  id uuid primary key default gen_random_uuid(),
  programme uuid not null references athlune_training_private.programmes on delete cascade,
  recipient uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  message text not null check(char_length(message)<=240),
  state text not null default 'pending' check(state in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  unique(programme,recipient)
);
create index training_invitations_recipient on athlune_training_private.invitations(recipient,created_at desc,id desc);
create table athlune_training_private.sessions (
  id uuid primary key default gen_random_uuid(),
  programme uuid unique not null references athlune_training_private.programmes on delete cascade,
  host uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  title text not null check(char_length(title) between 1 and 100),
  starts_at timestamptz not null,
  minutes integer not null check(minutes between 5 and 300),
  message text not null check(char_length(message)<=240),
  version integer not null default 1,
  cancelled boolean not null default false,
  created_at timestamptz not null default now()
);
create index training_sessions_host on athlune_training_private.sessions(host,created_at desc,id desc);
create table athlune_training_private.participants (
  session_id uuid not null references athlune_training_private.sessions on delete cascade,
  person uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  state text not null default 'pending' check(state in ('pending','accepted','declined')),
  completed_at timestamptz,
  primary key(session_id,person)
);
create index training_participants_person on athlune_training_private.participants(person,session_id);
create table athlune_training_private.activities (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  fitness_profile uuid not null references public.athlune_profiles(id) on delete cascade,
  workout text not null,
  summary jsonb not null,
  created_at timestamptz not null default now(),
  unique(owner,fitness_profile,workout)
);
create index training_activities_owner on athlune_training_private.activities(owner,created_at desc,id desc);
create index training_activities_date on athlune_training_private.activities(created_at desc,id desc);
create table athlune_training_private.reactions (
  activity uuid not null references athlune_training_private.activities on delete cascade,
  actor uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  kind text not null check(kind in ('like','celebrate')),
  primary key(activity,actor)
);
create index training_reactions_actor on athlune_training_private.reactions(actor);
create table athlune_training_private.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  actor uuid not null references athlune_connect_private.profiles(id) on delete cascade,
  kind text not null check(kind in ('routine_invited','routine_accepted','session_invited','session_upcoming',
    'session_rescheduled','session_cancelled','activity_reacted')),
  invitation uuid references athlune_training_private.invitations(id) on delete cascade,
  session_id uuid references athlune_training_private.sessions(id) on delete cascade,
  activity uuid references athlune_training_private.activities(id) on delete cascade,
  event_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(recipient,actor,event_key),
  check(num_nonnulls(invitation,session_id,activity)=1),
  check(recipient<>actor or kind='session_upcoming')
);
create index training_inbox on athlune_training_private.notifications(recipient,created_at desc,id desc);
create index training_inbox_unread on athlune_training_private.notifications(recipient,created_at desc) where read_at is null;

do $$
declare t text;
begin
  foreach t in array array['rollout','catalog','programmes','invitations','sessions','participants','activities','reactions','notifications'] loop
    execute format('alter table athlune_training_private.%I enable row level security',t);
  end loop;
end;
$$;
revoke all on all tables in schema athlune_training_private from public,anon,authenticated;

create function athlune_training_private.friends(a uuid,b uuid)
returns boolean language sql stable set search_path = '' as $$
  select athlune_connect_private.is_friend(a,b) and not athlune_connect_private.blocked(a,b)
    and exists (select from athlune_connect_private.profiles p where p.id=b and athlune_connect_private.open_account(p.account_id));
$$;

create function athlune_training_private.snapshot(input jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare entry jsonb; result jsonb := '[]'; name text := btrim(input->>'name'); sets numeric; reps numeric; rest numeric;
begin
  if char_length(name) not between 1 and 100 or name is null or name ~ '[[:cntrl:]]'
    or jsonb_typeof(input->'exercises') is distinct from 'array' then return null; end if;
  if jsonb_array_length(input->'exercises') not between 1 and 30 then return null; end if;
  for entry in select value from jsonb_array_elements(input->'exercises') loop
    if not exists(select from athlune_training_private.catalog c where c.id=entry->>'id') then return null; end if;
    sets := (entry->>'sets')::numeric; reps := (entry->>'reps')::numeric; rest := (entry->>'rest')::numeric;
    if sets is null or reps is null or rest is null or sets not between 1 and 10 or trunc(sets)<>sets
      or reps not between 1 and 1000 or rest not between 0 and 600 then return null; end if;
    result := result || jsonb_strip_nulls(jsonb_build_object('id',entry->>'id','sets',sets,'reps',reps,'rest',rest,
      'tempo',case when entry->>'tempo' ~ '^[0-9]-[0-9]-[0-9]-[0-9]$' then entry->>'tempo' end,
      'superset',case when entry->>'superset' in ('A','B','C') then entry->>'superset' end,
      'maxReps',case when entry->>'maxReps' ~ '^[0-9]{1,4}$' and (entry->>'maxReps')::numeric between reps and 1000 then (entry->>'maxReps')::integer end));
  end loop;
  return jsonb_build_object('format','formfit-routine-v1','name',name,'exercises',result);
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end;
$$;

create function athlune_training_private.visible_session(a uuid,s uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists(select from athlune_training_private.sessions t
    where t.id=s and (t.host=a or (athlune_training_private.friends(a,t.host)
      and exists(select from athlune_training_private.participants p where p.session_id=s and p.person=a))));
$$;

create function athlune_training_private.visible_activity(a uuid,e uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists(select from athlune_training_private.activities t
    join athlune_connect_private.privacy v on v.profile_id=t.owner
    where t.id=e and (t.owner=a or (v.activity_sharing and athlune_training_private.friends(a,t.owner))));
$$;

create function athlune_training_private.notify(who uuid, by_whom uuid, type text, key text,
  invite uuid default null, schedule uuid default null, event uuid default null)
returns void language sql set search_path = '' as $$
  insert into athlune_training_private.notifications(recipient,actor,kind,event_key,invitation,session_id,activity)
  values(who,by_whom,type,key,invite,schedule,event) on conflict(recipient,actor,event_key) do nothing;
$$;

create function athlune_training_private.create_share(a uuid, action text, p jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare snapshot jsonb; targets uuid[]; b uuid; program uuid; session uuid; row_id uuid; operation_key uuid := (p->>'operation')::uuid;
  kind text := case when action='schedule' then 'session' else 'share' end;
  note text := btrim(coalesce(p->>'message','')); title text := btrim(p->>'title');
  starts timestamptz; minutes integer;
begin
  if operation_key is null or char_length(note)>240 or jsonb_typeof(p->'friends') is distinct from 'array' then
    return jsonb_build_object('error','invalid_input'); end if;
  select array(select distinct value::uuid from jsonb_array_elements_text(p->'friends')) into targets;
  if cardinality(targets) not between 1 and 8 or a=any(targets) then return jsonb_build_object('error','friend_required'); end if;
  perform from athlune_connect_private.profiles where id=a or id=any(targets) order by id for update;
  select id into program from athlune_training_private.programmes where owner=a and programmes.operation=operation_key and purpose=kind;
  if found then return jsonb_build_object('ok',true,'id',program); end if;
  if exists(select from unnest(targets) as target where target is null or not athlune_training_private.friends(a,target)) then
    return jsonb_build_object('error','friend_required'); end if;
  snapshot := athlune_training_private.snapshot(p->'snapshot');
  if snapshot is null then return jsonb_build_object('error','invalid_programme'); end if;
  if action='schedule' then
    starts := (p->>'starts_at')::timestamptz;
    minutes := (p->>'minutes')::integer;
    if title is null or char_length(title) not between 1 and 100 or title ~ '[[:cntrl:]]'
      or starts is null or not isfinite(starts) or starts<=now() or starts>now()+interval '180 days'
      or minutes is null or minutes not between 5 and 300 then return jsonb_build_object('error','invalid_schedule'); end if;
  end if;
  insert into athlune_training_private.programmes(owner,operation,purpose,snapshot) values(a,operation_key,kind,snapshot)
    on conflict(owner,operation) do nothing returning id into program;
  if program is null then return jsonb_build_object('error','invalid_input'); end if;
  if action='schedule' then
    insert into athlune_training_private.sessions(programme,host,title,starts_at,minutes,message)
      values(program,a,title,starts,minutes,note) returning id into session;
    insert into athlune_training_private.participants(session_id,person,state) values(session,a,'accepted');
  end if;
  foreach b in array targets loop
    if action='schedule' then
      insert into athlune_training_private.participants(session_id,person) values(session,b);
      perform athlune_training_private.notify(b,a,'session_invited','session-invite:'||session,null,session);
    else
      insert into athlune_training_private.invitations(programme,recipient,message) values(program,b,note) returning id into row_id;
      perform athlune_training_private.notify(b,a,'routine_invited','routine-invite:'||row_id,row_id);
    end if;
  end loop;
  return jsonb_build_object('ok',true,'id',program);
end;
$$;

create function athlune_training_private.workout_summary(who uuid, profile uuid, workout_id text)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('programme',left(coalesce(w.payload->>'name','Workout'),100),
    'duration_ms',case when jsonb_typeof(w.payload->'durationMs')='number' then least(86400000,greatest(0,(w.payload->>'durationMs')::numeric)) end,
    'exercises',completed.exercises,'sets',completed.sets)
  from public.athlune_records w cross join lateral (
    select count(distinct e.record_id) as exercises,count(*) as sets
    from public.athlune_records e join public.athlune_records s on s.profile_id=e.profile_id and
      s.parent_kind='exercise' and s.parent_id=e.record_id and not s.deleted and s.payload->'done'='true'::jsonb
    where e.profile_id=w.profile_id and e.parent_kind='workout' and e.parent_id=w.record_id and not e.deleted
  ) completed
  where w.owner_id=who and w.profile_id=profile and w.kind='workout' and w.record_id=workout_id and not w.deleted
    and completed.sets>0;
$$;

create function athlune_training_private.training_summary(a uuid, who uuid, profile uuid, workout_id text, options jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare summary jsonb := athlune_training_private.workout_summary(who,profile,workout_id);
  highlights text[] := '{}'; completed integer; shared_session text; matches text[];
begin
  if summary is null then return null; end if;
  if options->'milestones' = 'true'::jsonb then
    select count(*) into completed from public.athlune_records w where w.profile_id=profile and w.owner_id=who
      and w.kind='workout' and not w.deleted and w.payload->>'date' between to_char(current_date-27,'YYYY-MM-DD') and to_char(current_date,'YYYY-MM-DD')
      and exists(select from public.athlune_records e join public.athlune_records s on s.profile_id=e.profile_id
        and s.parent_kind='exercise' and s.parent_id=e.record_id and not s.deleted and s.payload->'done'='true'::jsonb
        where e.profile_id=w.profile_id and e.parent_kind='workout' and e.parent_id=w.record_id and not e.deleted);
    if completed>=4 then highlights := array_append(highlights,'four-workouts-28d'); end if;
  end if;
  if options->'achievements' = 'true'::jsonb then
    select array(select unnest(v.achievements) from athlune_connect_private.privacy v where v.profile_id=a and v.show_achievements) into matches;
    highlights := highlights || matches;
  end if;
  if options->'session' = 'true'::jsonb then
    select 'Training Together' into shared_session from athlune_training_private.participants p join athlune_training_private.sessions t on t.id=p.session_id
    where p.person=a and p.state='accepted' and p.completed_at is not null and 'training-'||t.id::text=workout_id
      and athlune_training_private.visible_session(a,t.id);
  end if;
  return jsonb_strip_nulls(summary || jsonb_build_object('milestones',highlights,'training',shared_session));
end;
$$;

create function athlune_training_private.notice_visible(a uuid,n athlune_training_private.notifications)
returns boolean language sql stable set search_path = '' as $$
  select n.recipient=a and (n.actor=a or athlune_training_private.friends(a,n.actor))
    and case when n.activity is not null then
      athlune_training_private.visible_activity(a,n.activity) and exists(
        select from athlune_training_private.reactions r where r.activity=n.activity and r.actor=n.actor)
    when n.session_id is not null then
      athlune_training_private.visible_session(a,n.session_id) and (n.kind<>'session_upcoming' or exists(
        select from athlune_training_private.sessions t where t.id=n.session_id and not t.cancelled and t.starts_at>=now() and n.event_key='upcoming:'||t.id||':'||t.version))
    else true end;
$$;

create function athlune_training_private.list(a uuid, action text, p jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare items jsonb; after_time timestamptz := coalesce((p->>'after_time')::timestamptz,'infinity');
  after_id uuid := coalesce((p->>'after_id')::uuid,'ffffffff-ffff-ffff-ffff-ffffffffffff');
begin
  if action in ('sent','received') then
    select coalesce(jsonb_agg(item),'[]') into items from (
      select jsonb_build_object('id',i.id,'created_at',i.created_at,'state',i.state,'message',i.message,
        'snapshot',g.snapshot,'programme_id',g.id,'peer',athlune_connect_private.card(a,
        case when i.recipient=a then g.owner else i.recipient end)) item
      from athlune_training_private.invitations i join athlune_training_private.programmes g on g.id=i.programme
      where (i.created_at,i.id)<(after_time,after_id)
        and ((action='sent' and g.owner=a and athlune_training_private.friends(a,i.recipient)) or
          (action='received' and i.recipient=a and athlune_training_private.friends(a,g.owner)))
      order by i.created_at desc,i.id desc limit 12
    ) q;
  elsif action='sessions' then
    select coalesce(jsonb_agg(item),'[]') into items from (
      select jsonb_build_object('id',t.id,'created_at',t.created_at,'title',t.title,'starts_at',t.starts_at,'state',me.state,
        'minutes',t.minutes,'cancelled',t.cancelled,'completed',me.completed_at is not null,'host',t.host=a) item
      from athlune_training_private.participants me join athlune_training_private.sessions t on t.id=me.session_id
      where me.person=a and (t.created_at,t.id)<(after_time,after_id) and athlune_training_private.visible_session(a,t.id)
      order by t.created_at desc,t.id desc limit 12
    ) q;
  elsif action='activity' then
    select coalesce(jsonb_agg(item),'[]') into items from (
      select jsonb_build_object('id',e.id,'created_at',e.created_at,'summary',e.summary,
        'mine',e.owner=a,'actor',case when e.owner=a then null else athlune_connect_private.card(a,e.owner) end,
        'mine_reaction',reaction.mine,'likes',reaction.likes,'celebrates',reaction.celebrates) item
      from athlune_training_private.activities e cross join lateral (
        select max(r.kind) filter(where r.actor=a) as mine,count(*) filter(where r.kind='like') as likes,
          count(*) filter(where r.kind='celebrate') as celebrates
        from athlune_training_private.reactions r where r.activity=e.id and (r.actor=a or r.actor=e.owner or
          (athlune_training_private.friends(a,r.actor) and athlune_training_private.friends(e.owner,r.actor)))
      ) reaction
      where (e.created_at,e.id)<(after_time,after_id) and athlune_training_private.visible_activity(a,e.id)
      order by e.created_at desc,e.id desc limit 12
    ) q;
  else
    select coalesce(jsonb_agg(item),'[]') into items from (
      select jsonb_build_object('id',n.id,'created_at',n.created_at,'kind',n.kind,'read',n.read_at is not null,
        'session_id',n.session_id,'actor',case when n.actor=a then null else athlune_connect_private.card(a,n.actor) end) item
      from athlune_training_private.notifications n where n.recipient=a and (n.created_at,n.id)<(after_time,after_id)
        and athlune_training_private.notice_visible(a,n)
      order by n.created_at desc,n.id desc limit 12
    ) q;
  end if;
  return jsonb_build_object('items',items,'more',jsonb_array_length(items)=12);
end;
$$;

create function athlune_training_private.session_details(a uuid, target uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('session',jsonb_build_object('id',t.id,'title',t.title,'starts_at',t.starts_at,
    'minutes',t.minutes,'message',t.message,'cancelled',t.cancelled,'version',t.version,'host',t.host=a,
    'snapshot',g.snapshot,'programme_id',g.id,'state',me.state,'completed',me.completed_at is not null,
    'participants',coalesce((select jsonb_agg(jsonb_build_object('person',case when other.person=a then null else
      athlune_connect_private.card(a,other.person) end,'self',other.person=a,'state',other.state,
      'completed',other.completed_at is not null,'host',other.person=t.host) order by other.person)
      from athlune_training_private.participants other where other.session_id=t.id
        and (other.person=a or athlune_training_private.friends(a,other.person))), '[]'::jsonb)))
  from athlune_training_private.sessions t join athlune_training_private.programmes g on g.id=t.programme
  join athlune_training_private.participants me on me.session_id=t.id and me.person=a
  where t.id=target and athlune_training_private.visible_session(a,t.id);
$$;

create function athlune_training_private.change_invitation(a uuid, target uuid, action text)
returns jsonb language plpgsql set search_path = '' as $$
declare i athlune_training_private.invitations; owner_id uuid;
begin
  select * into i from athlune_training_private.invitations where id=target;
  if not found then return jsonb_build_object('error','training_unavailable'); end if;
  select owner into owner_id from athlune_training_private.programmes where id=i.programme;
  if (action='cancel_share' and a<>owner_id) or (action<>'cancel_share' and a<>i.recipient) then
    return jsonb_build_object('error','training_unavailable'); end if;
  perform athlune_connect_private.pair_lock(owner_id,i.recipient);
  if not athlune_training_private.friends(a,case when a=owner_id then i.recipient else owner_id end) then
    return jsonb_build_object('error','training_unavailable'); end if;
  update athlune_training_private.invitations set state=case action when 'accept_share' then 'accepted'
    when 'decline_share' then 'declined' else 'cancelled' end where id=target and state='pending';
  if not found then return jsonb_build_object('error','training_changed'); end if;
  if action='accept_share' then perform athlune_training_private.notify(owner_id,a,'routine_accepted','routine-accept:'||target,target); end if;
  return jsonb_build_object('ok',true);
end;
$$;

create function athlune_training_private.change_session(a uuid, who uuid, target uuid, action text, p jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare t athlune_training_private.sessions; member athlune_training_private.participants;
  profile uuid; workout_id text; starts timestamptz; started_at timestamptz; peer uuid; kind text;
begin
  select * into t from athlune_training_private.sessions where id=target for update;
  if not found or not athlune_training_private.visible_session(a,target) then
    return jsonb_build_object('error',case when action='complete' then 'training_closed' else 'training_unavailable' end); end if;
  if t.cancelled then return jsonb_build_object('error','training_changed'); end if;
  if action in ('reschedule','cancel_session') then
    if t.host<>a then return jsonb_build_object('error','training_unavailable'); end if;
    if t.version is distinct from (p->>'version')::integer then return jsonb_build_object('error','training_changed'); end if;
    if action='reschedule' then
      starts := (p->>'starts_at')::timestamptz;
      if starts is null or not isfinite(starts) or starts<=now() or starts>now()+interval '180 days' then
        return jsonb_build_object('error','invalid_schedule'); end if;
      if exists(select from athlune_training_private.participants where session_id=target and completed_at is not null) then
        return jsonb_build_object('error','training_changed'); end if;
      update athlune_training_private.sessions set starts_at=starts,version=version+1 where id=target;
      kind := 'session_rescheduled';
    else
      update athlune_training_private.sessions set cancelled=true,version=version+1 where id=target;
      kind := 'session_cancelled';
    end if;
    for peer in select person from athlune_training_private.participants
      where session_id=target and person<>a and state<>'declined' and athlune_training_private.friends(a,person)
    loop
      perform athlune_training_private.notify(peer,a,kind,kind||':'||target||':'||(t.version+1),null,target);
    end loop;
  elsif action in ('accept_session','decline_session') then
    if t.host=a or now() > t.starts_at+interval '24 hours' then return jsonb_build_object('error','training_unavailable'); end if;
    if t.version is distinct from (p->>'version')::integer then return jsonb_build_object('error','training_changed'); end if;
    update athlune_training_private.participants set state=case when action='accept_session' then 'accepted' else 'declined' end
      where session_id=target and person=a and completed_at is null;
  else
    select * into member from athlune_training_private.participants where session_id=target and person=a for update;
    if member.state<>'accepted' then return jsonb_build_object('error','training_closed'); end if;
    if member.completed_at is not null then return jsonb_build_object('ok',true); end if;
    profile := (p->>'fitness_profile')::uuid;
    workout_id := 'training-'||target::text;
    if athlune_training_private.workout_summary(who,profile,workout_id) is null then
      return jsonb_build_object('error','sync_workout'); end if;
    select case when jsonb_typeof(w.payload->'started')='number' and (w.payload->>'started')::numeric between 1 and 9999999999999
      then to_timestamp((w.payload->>'started')::double precision/1000) end
      into started_at from public.athlune_records w where w.profile_id=profile and w.owner_id=who and w.kind='workout'
        and w.record_id=workout_id and not w.deleted;
    if started_at is null or started_at not between t.starts_at-interval '30 minutes' and t.starts_at+interval '24 hours' then
      return jsonb_build_object('error','outside_session'); end if;
    update athlune_training_private.participants set completed_at=now() where session_id=target and person=a;
  end if;
  return jsonb_build_object('ok',true);
end;
$$;

create function athlune_training_private.upcoming(a uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare meetings jsonb; unread integer; t record;
begin
  for t in select s.id,s.version,s.host from athlune_training_private.participants m join athlune_training_private.sessions s on s.id=m.session_id
    where m.person=a and m.state='accepted' and not s.cancelled and s.starts_at between now() and now()+interval '1 hour'
      and athlune_training_private.visible_session(a,s.id) order by s.starts_at limit 12
  loop
    perform athlune_training_private.notify(a,t.host,'session_upcoming','upcoming:'||t.id||':'||t.version,null,t.id);
  end loop;
  select coalesce(jsonb_agg(to_jsonb(q)),'[]') into meetings from (
    select s.id,s.starts_at,s.version from athlune_training_private.participants m join athlune_training_private.sessions s on s.id=m.session_id
    where m.person=a and m.state='accepted' and not s.cancelled and s.starts_at between now() and now()+interval '7 days'
      and athlune_training_private.visible_session(a,s.id) order by s.starts_at limit 12
  ) q;
  select count(*) into unread from (select 1 from athlune_training_private.notifications n
    where n.recipient=a and n.read_at is null and athlune_training_private.notice_visible(a,n) limit 100) q;
  return jsonb_build_object('unread',unread,'upcoming',meetings);
end;
$$;

create function athlune_training_private.export_owner(a uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'programmes',coalesce((select jsonb_agg(to_jsonb(g)-'owner'-'operation')
      from athlune_training_private.programmes g where g.owner=a),'[]'),
    'outgoing_invitations',coalesce((select jsonb_agg(to_jsonb(i))
      from athlune_training_private.invitations i join athlune_training_private.programmes g on g.id=i.programme
      where g.owner=a),'[]'),
    'received_invitations',coalesce((select jsonb_agg(to_jsonb(i)-'recipient')
      from athlune_training_private.invitations i join athlune_training_private.programmes g on g.id=i.programme
      where i.recipient=a and athlune_training_private.friends(a,g.owner)),'[]'),
    'hosted_sessions',coalesce((select jsonb_agg(to_jsonb(t)-'host')
      from athlune_training_private.sessions t where t.host=a),'[]'),
    'participation',coalesce((select jsonb_agg(to_jsonb(p)-'person')
      from athlune_training_private.participants p where p.person=a),'[]'),
    'shared_activity',coalesce((select jsonb_agg(to_jsonb(e)-'owner')
      from athlune_training_private.activities e where e.owner=a),'[]'),
    'reactions',coalesce((select jsonb_agg(to_jsonb(r)-'actor') from athlune_training_private.reactions r where r.actor=a),'[]'),
    'notifications',coalesce((select jsonb_agg(to_jsonb(n)-'recipient') from athlune_training_private.notifications n
      where n.recipient=a and athlune_training_private.notice_visible(a,n)),'[]'));
$$;

create function public.athlune_training(action text, params jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); a uuid; target uuid; owner_id uuid; profile uuid; workout_id text;
  result jsonb; reaction text; allowed boolean;
begin
  perform athlune_internal.require_active_session();
  if who is null or auth.jwt()->'is_anonymous'='true'::jsonb or not athlune_connect_private.open_account(who) then
    raise exception 'Training account unavailable' using errcode='42501'; end if;
  if jsonb_typeof(params) is distinct from 'object' or octet_length(params::text)>24576 then
    return jsonb_build_object('error','invalid_input'); end if;
  select id into a from athlune_connect_private.profiles where account_id=who;
  if action='export' then return jsonb_build_object('training',case when a is not null then athlune_training_private.export_owner(a) end); end if;
  if a is null or (select enabled from athlune_connect_private.rollout where singleton) is distinct from true
    or (select enabled from athlune_training_private.rollout where singleton) is distinct from true then
    return jsonb_build_object('error','training_unavailable'); end if;
  if not athlune_connect_private.charge(who,'training:'||case when action in ('activity','sessions','session','inbox','summary','sent','received','preview') then 'read' else 'write' end,
    case when action in ('activity','sessions','session','inbox','summary','sent','received','preview') then 90 else 25 end) then
    return jsonb_build_object('error','rate_limited'); end if;
  if action='summary' then return athlune_training_private.upcoming(a); end if;
  if action in ('sent','received','sessions','activity','inbox') then return athlune_training_private.list(a,action,params); end if;
  if action in ('share','schedule') then return athlune_training_private.create_share(a,action,params); end if;
  if action in ('preview','publish') then
    select activity_sharing into allowed from athlune_connect_private.privacy where profile_id=a;
    if allowed is distinct from true then return jsonb_build_object('error','activity_opt_in'); end if;
    profile := (params->>'fitness_profile')::uuid;
    workout_id := params->>'workout';
    result := athlune_training_private.training_summary(a,who,profile,workout_id,params);
    if result is null then return jsonb_build_object('error','sync_workout'); end if;
    if action='preview' then return jsonb_build_object('summary',result); end if;
    if params->'approved' is distinct from result then return jsonb_build_object('error','training_changed'); end if;
    insert into athlune_training_private.activities(owner,fitness_profile,workout,summary) values(a,profile,workout_id,result)
      on conflict(owner,fitness_profile,workout) do nothing;
    return jsonb_build_object('ok',true);
  end if;
  target := (params->>'id')::uuid;
  if target is null then return jsonb_build_object('error','invalid_input'); end if;
  if action='session' then
    return coalesce(athlune_training_private.session_details(a,target),jsonb_build_object('error','training_unavailable'));
  end if;
  if action in ('accept_share','decline_share','cancel_share') then
    return athlune_training_private.change_invitation(a,target,action); end if;
  if action in ('accept_session','decline_session','reschedule','cancel_session','complete') then
    return athlune_training_private.change_session(a,who,target,action,params); end if;
  if action='retract' then
    delete from athlune_training_private.activities where id=target and owner=a;
    return jsonb_build_object('ok',true);
  end if;
  if action in ('read','unread') then
    update athlune_training_private.notifications n set read_at=case when action='read' then now() end
      where id=target and recipient=a and athlune_training_private.notice_visible(a,n);
    if not found then return jsonb_build_object('error','training_unavailable'); end if;
    return jsonb_build_object('ok',true);
  end if;
  if action='react' then
    select owner into owner_id from athlune_training_private.activities where id=target;
    if not found or owner_id=a then return jsonb_build_object('error','training_unavailable'); end if;
    perform athlune_connect_private.pair_lock(a,owner_id);
    perform from athlune_training_private.activities where id=target for update;
    if not found or not athlune_training_private.visible_activity(a,target) then
      return jsonb_build_object('error','training_unavailable'); end if;
    reaction := params->>'reaction';
    if reaction is null then
      delete from athlune_training_private.reactions where activity=target and actor=a;
    elsif reaction in ('like','celebrate') then
      insert into athlune_training_private.reactions(activity,actor,kind) values(target,a,reaction)
        on conflict(activity,actor) do update set kind=excluded.kind;
      perform athlune_training_private.notify(owner_id,a,'activity_reacted','reaction:'||target,null,null,target);
    else return jsonb_build_object('error','invalid_input'); end if;
    return jsonb_build_object('ok',true);
  end if;
  return jsonb_build_object('error','invalid_input');
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  return jsonb_build_object('error','invalid_input');
end;
$$;

revoke all on all functions in schema athlune_training_private from public,anon,authenticated;
revoke all on function public.athlune_training(text,jsonb) from public,anon,authenticated;
grant execute on function public.athlune_training(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
