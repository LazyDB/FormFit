begin;

create table public.athlune_accounts (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  deleting boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.athlune_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.athlune_accounts(owner_id) on delete cascade,
  origin_key text not null check (length(origin_key) between 1 and 128),
  label text not null check (length(label) between 1 and 200),
  revision bigint not null default 0 check (revision between 0 and 9007199254740991),
  created_at timestamptz not null default now(),
  unique (owner_id, origin_key),
  unique (id, owner_id)
);

create function public.athlune_valid_payload(kind text, data jsonb)
returns boolean language sql immutable strict set search_path = '' as $$
  select jsonb_typeof(data) = 'object' and octet_length(data::text) <= 16384 and
    case kind
      when 'profile' then jsonb_typeof(data->'name') = 'string'
        and length(data->>'name') between 1 and 200
      when 'manual_activity' then (data->>'steps' is null or
        (jsonb_typeof(data->'steps') = 'number' and (data->>'steps')::numeric between 0 and 100000))
        and (data->>'sleep' is null or
        (jsonb_typeof(data->'sleep') = 'number' and (data->>'sleep')::numeric between 0 and 24))
      when 'hydration' then jsonb_typeof(data->'amount') = 'number'
        and (data->>'amount')::numeric between 0 and 20000
      when 'photo' then jsonb_typeof(data->'bytes') = 'number'
        and (data->>'bytes')::numeric between 1 and 4194304
      when 'food' then jsonb_typeof(data->'foodId') = 'string'
        and (data->>'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      when 'prescription' then jsonb_typeof(data->'exercise') = 'string'
        and (data->>'position') ~ '^[0-9]{1,6}$'
      when 'exercise' then jsonb_typeof(data->'exercise') = 'string'
        and (data->>'position') ~ '^[0-9]{1,6}$'
      when 'set' then jsonb_typeof(data->'done') = 'boolean'
        and (data->>'position') ~ '^[0-9]{1,6}$'
      when 'routine' then jsonb_typeof(data->'name') = 'string'
        and (data->>'position') ~ '^[0-9]{1,6}$'
      else true
    end is true
    and not exists (
      select from jsonb_each(case when jsonb_typeof(data) = 'object' then data else '{}'::jsonb end) as property
       where jsonb_typeof(property.value) not in ('boolean','number','string','null')
         or not property.key = any(string_to_array(case kind
           when 'profile' then 'name age height weight sex goal level activity equipment days minutes diet budget pushups kneepushups medical'
           when 'preference' then 'appearance notes advanced vibrate announce'
           when 'routine' then 'name position'
           when 'prescription' then 'exercise sets reps maxReps rest tempo superset position'
           when 'workout' then 'date started ended name routineId durationMs note difficulty energy'
           when 'exercise' then 'exercise rest target maxReps tempo superset originalSetCount pain position'
           when 'set' then 'weight reps done type rir rpe distance position'
           when 'food' then 'date foodId name qty meal kcal protein carbs fat fibre sugar sodium calcium iron potassium cost amount unit source labelAmount labelUnit code recipeName recipeGroup'
           when 'custom_food' then 'name kcal protein carbs fat fibre sugar sodium calcium iron potassium cost amount unit source labelAmount labelUnit code aisle'
           when 'measurement' then 'date weight neck shoulders chest waist abdomen hips leftArm rightArm leftForearm rightForearm leftThigh rightThigh leftCalf rightCalf bodyFat arms thighs notes'
           when 'hydration' then 'amount'
           when 'manual_activity' then 'steps sleep'
           when 'exercise_note' then 'note'
           when 'photo' then 'date pose notes createdAt bytes'
           else ''
         end, ' '))
    );
$$;

create table public.athlune_records (
  profile_id uuid not null,
  owner_id uuid not null,
  kind text not null check (kind in ('profile','preference','routine','prescription','workout','exercise','set',
    'food','custom_food','measurement','hydration','manual_activity','exercise_note','saved','photo')),
  record_id text not null check (length(record_id) between 1 and 512),
  parent_id text,
  parent_kind text generated always as (case kind when 'prescription' then 'routine' when 'exercise' then 'workout' when 'set' then 'exercise' end) stored,
  payload jsonb not null,
  deleted boolean not null default false,
  revision bigint not null check (revision between 1 and 9007199254740991),
  primary key (profile_id,kind,record_id),
  foreign key (profile_id,owner_id) references public.athlune_profiles(id,owner_id) on delete cascade,
  foreign key (profile_id,parent_kind,parent_id) references public.athlune_records(profile_id,kind,record_id) deferrable,
  check ((kind in ('prescription','exercise','set')) = (parent_id is not null)),
  check (kind <> 'profile' or (record_id = 'profile' and not deleted)),
  check (kind <> 'preference' or (record_id = 'local' and not deleted)),
  check (kind not in ('hydration','manual_activity') or record_id ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  check ((deleted and payload = '{}'::jsonb) or (not deleted and public.athlune_valid_payload(kind,payload)))
);
create unique index athlune_records_cursor on public.athlune_records(profile_id,revision);
create index athlune_records_parent on public.athlune_records(profile_id,parent_kind,parent_id);
create table public.athlune_operations (
  profile_id uuid not null,
  owner_id uuid not null,
  operation_id uuid not null,
  kind text not null,
  record_id text not null,
  revision bigint not null,
  primary key (profile_id,operation_id),
  foreign key (profile_id,owner_id) references public.athlune_profiles(id,owner_id) on delete cascade,
  foreign key (profile_id,kind,record_id) references public.athlune_records(profile_id,kind,record_id) on delete cascade
);
create index athlune_operations_record on public.athlune_operations(profile_id,kind,record_id);

alter table public.athlune_accounts enable row level security;
alter table public.athlune_profiles enable row level security;
alter table public.athlune_records enable row level security;
alter table public.athlune_operations enable row level security;

create policy athlune_own_account on public.athlune_accounts for select to authenticated
  using (owner_id = (select auth.uid()));

create function public.athlune_owner_open(owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select owner = (select auth.uid())
    and exists (select from public.athlune_accounts where owner_id = owner and not deleting);
$$;

-- Direct API mutations are revoked. These ownership policies also cover any future
-- authenticated table grant. Scoped RPCs below enforce ownership before writing.
do $$
declare dataset text;
begin
  foreach dataset in array array['athlune_profiles','athlune_records','athlune_operations'] loop
    execute format('create policy athlune_read on public.%I for select to authenticated using (public.athlune_owner_open(owner_id))', dataset);
    execute format('create policy athlune_insert on public.%I for insert to authenticated with check (public.athlune_owner_open(owner_id))', dataset);
    execute format('create policy athlune_update on public.%I for update to authenticated using (public.athlune_owner_open(owner_id)) with check (public.athlune_owner_open(owner_id))', dataset);
    execute format('create policy athlune_delete on public.%I for delete to authenticated using (public.athlune_owner_open(owner_id))', dataset);
  end loop;
end;
$$;

create function public.athlune_create_profile(origin text, title text)
returns public.athlune_profiles language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); result public.athlune_profiles;
begin
  if owner is null then raise exception 'Cloud account required' using errcode = '42501'; end if;
  insert into public.athlune_accounts(owner_id) values (owner) on conflict do nothing;
  perform from public.athlune_accounts where owner_id = owner and not deleting for share;
  if not found then raise exception 'Cloud account unavailable' using errcode = '42501'; end if;
  insert into public.athlune_profiles(owner_id,origin_key,label) values(owner,origin,title)
    on conflict (owner_id,origin_key) do nothing;
  select * into strict result from public.athlune_profiles where owner_id = owner and origin_key = origin;
  return result;
end;
$$;

create function public.athlune_push(target uuid, changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
  p public.athlune_profiles;
  old public.athlune_records;
  receipt public.athlune_operations;
  item jsonb;
  k text;
  rid text;
  incoming_parent text;
  pk text;
  tombstone boolean;
  base bigint;
  operation uuid;
  result jsonb := '[]'::jsonb;
begin
  perform from public.athlune_accounts where owner_id = owner and not deleting for share;
  if not found then raise exception 'Cloud account unavailable' using errcode = '42501'; end if;
  select * into p from public.athlune_profiles where id = target and owner_id = owner for update;
  if not found then raise exception 'Cloud profile unavailable' using errcode = '42501'; end if;
  if changes is null or jsonb_typeof(changes) <> 'array'
     or jsonb_array_length(changes) > 50 or octet_length(changes::text) > 1000000 then
    raise exception 'Invalid batch' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(changes) loop
    k := item->>'kind';
    rid := item->>'record_id';
    incoming_parent := item->>'parent_id';
    pk := case k when 'prescription' then 'routine' when 'exercise' then 'workout' when 'set' then 'exercise' end;
    base := (item->>'base_revision')::bigint;
    tombstone := (item->>'deleted')::boolean;
    operation := (item->>'operation_id')::uuid;
    if k is null or rid is null or base is null or base < 0 or operation is null or tombstone is null then
      raise exception 'Invalid operation' using errcode = '22023';
    end if;
    select * into receipt from public.athlune_operations where profile_id = target and operation_id = operation;
    if found then
      if (receipt.kind,receipt.record_id) is distinct from (k,rid) then
        raise exception 'Operation identity mismatch' using errcode = '22023';
      end if;
      select * into strict old from public.athlune_records where profile_id = target and kind = k and record_id = rid;
      result := result || jsonb_build_object('operation_id',operation,'status','accepted','applied_revision',receipt.revision,'row',to_jsonb(old));
      continue;
    end if;
    select * into old from public.athlune_records where profile_id = target and kind = k and record_id = rid;
    if coalesce(old.revision,0) <> base or (old.revision is not null and old.parent_id is distinct from incoming_parent) then
      result := result || jsonb_build_object('operation_id',operation,'status','conflict','row',case when old.revision is null then null else to_jsonb(old) end);
      continue;
    end if;
    if not tombstone and pk is not null and not exists (
      select from public.athlune_records where profile_id = target and kind = pk and record_id = incoming_parent and not deleted
    ) then
      result := result || jsonb_build_object('operation_id',operation,'status','parent_missing',
        'row',case when old.revision is null then null else to_jsonb(old) end, 'parent_kind',pk,'parent_id',incoming_parent);
      continue;
    end if;
    if tombstone and exists (
      select from public.athlune_records where profile_id = target and parent_kind = k and parent_id = rid and not deleted
    ) then
      result := result || jsonb_build_object('operation_id',operation,'status','children_exist','row',to_jsonb(old));
      continue;
    end if;
    p.revision := p.revision + 1;
    insert into public.athlune_records(profile_id,owner_id,kind,record_id,parent_id,payload,deleted,revision)
      values(target,owner,k,rid,incoming_parent,case when tombstone then '{}'::jsonb else item->'payload' end,tombstone,p.revision)
      on conflict (profile_id,kind,record_id) do update
      set payload = excluded.payload, deleted = excluded.deleted, revision = excluded.revision
      returning * into old;
    if k = 'profile' then p.label := old.payload->>'name'; end if;
    insert into public.athlune_operations(profile_id,owner_id,operation_id,kind,record_id,revision)
      values(target,owner,operation,k,rid,p.revision);
    result := result || jsonb_build_object('operation_id',operation,'status','accepted','applied_revision',p.revision,'row',to_jsonb(old));
  end loop;

  update public.athlune_profiles set revision = p.revision, label = p.label where id = target;
  return result;
end;
$$;

create function public.athlune_pull(target uuid, after_revision bigint default 0, page_size integer default 100)
returns setof public.athlune_records language plpgsql stable security definer set search_path = '' as $$
declare owner uuid := auth.uid();
begin
  if not public.athlune_owner_open(owner) or not exists (
    select from public.athlune_profiles where id = target and owner_id = owner
  ) then raise exception 'Cloud profile unavailable' using errcode = '42501'; end if;
  return query select * from public.athlune_records where profile_id = target and owner_id = owner
    and revision > greatest(after_revision,0) order by revision limit least(greatest(page_size,1),100);
end;
$$;

create function public.athlune_begin_delete(target uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.athlune_accounts(owner_id,deleting) values(target,true)
    on conflict(owner_id) do update set deleting = true;
$$;

-- The Edge Function must remove objects through the Storage API before deleting auth.users.
create function public.athlune_deletion_objects(target uuid)
returns table (name text) language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
    where o.bucket_id = 'athlune-progress'
      and (storage.foldername(o.name))[1] = target::text
      and exists (select from public.athlune_accounts where owner_id = target and deleting)
    order by o.name limit 100;
$$;

revoke all on public.athlune_accounts,public.athlune_profiles,public.athlune_records,public.athlune_operations from public,anon,authenticated;
grant select on public.athlune_accounts,public.athlune_profiles,public.athlune_records to authenticated;
revoke all on function public.athlune_valid_payload(text,jsonb),public.athlune_owner_open(uuid),
  public.athlune_create_profile(text,text),public.athlune_push(uuid,jsonb),public.athlune_pull(uuid,bigint,integer),
  public.athlune_begin_delete(uuid),public.athlune_deletion_objects(uuid) from public,anon,authenticated;
grant execute on function public.athlune_owner_open(uuid),public.athlune_create_profile(text,text),public.athlune_push(uuid,jsonb),
  public.athlune_pull(uuid,bigint,integer) to authenticated;
grant execute on function public.athlune_begin_delete(uuid),public.athlune_deletion_objects(uuid) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('athlune-progress','athlune-progress',false,4194304,array['image/jpeg']);

create function public.athlune_photo_access(object_name text, write_access boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); folders text[] := storage.foldername(object_name);
begin
  if owner is null or array_length(folders,1) is distinct from 2 or folders[1] is distinct from owner::text
    or storage.filename(object_name) !~ '^[0-9a-f]{64}\.jpg$' then return false; end if;
  if write_access then
    perform from public.athlune_accounts where owner_id = owner and not deleting for share;
  else
    perform from public.athlune_accounts where owner_id = owner and not deleting;
  end if;
  if not found then return false; end if;
  return exists (select from public.athlune_profiles where id::text = folders[2] and owner_id = owner);
end;
$$;
revoke all on function public.athlune_photo_access(text,boolean) from public,anon,authenticated;
grant execute on function public.athlune_photo_access(text,boolean) to authenticated;

create policy athlune_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'athlune-progress' and public.athlune_photo_access(name,false));
create policy athlune_photo_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'athlune-progress' and public.athlune_photo_access(name,true));
create policy athlune_photo_update on storage.objects for update to authenticated
  using (bucket_id = 'athlune-progress' and public.athlune_photo_access(name,true))
  with check (bucket_id = 'athlune-progress' and public.athlune_photo_access(name,true));
create policy athlune_photo_delete on storage.objects for delete to authenticated
  using (bucket_id = 'athlune-progress' and public.athlune_photo_access(name,true));

-- Existing permissive Storage policies cannot grant access to this bucket.
create policy athlune_photo_guard_authenticated on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'athlune-progress' or public.athlune_photo_access(name,false))
  with check (bucket_id <> 'athlune-progress' or public.athlune_photo_access(name,true));
create policy athlune_photo_guard_anon on storage.objects as restrictive for all to anon
  using (bucket_id <> 'athlune-progress') with check (bucket_id <> 'athlune-progress');

commit;
