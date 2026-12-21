begin;

alter table public.marketplace_listings
  add column content_version integer not null default 1 check (content_version > 0),
  add column content_command jsonb not null default '{}'::jsonb;

create function private.marketplace_listing_content(name text, summary text, description text, details jsonb)
returns jsonb language sql immutable security invoker set search_path = '' as $function$
  select jsonb_build_object('name', btrim(name), 'summary', btrim(summary), 'description', btrim(description),
    'details', jsonb_build_object('specifications', '[]'::jsonb, 'careInstructions', '', 'fitNotes', '', 'sizeGuide', null) || details);
$function$;

create function private.valid_marketplace_content(content jsonb, variants jsonb)
returns boolean language plpgsql immutable security invoker set search_path = '' as $function$
begin
  if jsonb_typeof(content) is distinct from 'object'
    or not (content ?& array['name','summary','description','details'])
    or (content - array['name','summary','description','details']) <> '{}'::jsonb
    or jsonb_typeof(content->'name') is distinct from 'string'
    or jsonb_typeof(content->'summary') is distinct from 'string'
    or jsonb_typeof(content->'description') is distinct from 'string' then return false; end if;
  return length(content->>'name') <= 200 and length(btrim(content->>'name')) > 0
    and length(content->>'summary') <= 500 and length(content->>'description') <= 10000
    and private.valid_marketplace_details(content->'details', variants);
end;
$function$;
revoke all on function private.marketplace_listing_content(text,text,text,jsonb), private.valid_marketplace_content(jsonb,jsonb) from public, anon;
grant execute on function private.marketplace_listing_content(text,text,text,jsonb), private.valid_marketplace_content(jsonb,jsonb) to authenticated;

create table public.marketplace_listing_changes (
  id uuid primary key,
  listing_id text not null references public.marketplace_listings(id),
  brand_id text not null references public.marketplace_brands(id),
  created_by uuid not null references auth.users(id),
  base_content_version integer not null check (base_content_version > 0),
  base_content jsonb not null,
  proposed_content jsonb not null,
  status text not null check (status in ('draft','pending_review','rejected','applied','withdrawn')),
  revision integer not null check (revision > 0),
  review_note text not null default '' check (length(review_note) <= 2000),
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  command jsonb not null default '{}'::jsonb
);
create unique index marketplace_one_active_listing_change on public.marketplace_listing_changes(listing_id)
  where status in ('draft','pending_review','rejected');
create index marketplace_listing_changes_brand on public.marketplace_listing_changes(brand_id,updated_at desc);
create index marketplace_listing_changes_pending on public.marketplace_listing_changes(updated_at) where status = 'pending_review';
alter table public.marketplace_listing_changes enable row level security;
revoke all on public.marketplace_listing_changes from public, anon, authenticated;
grant select on public.marketplace_listing_changes to authenticated;
grant insert(id,listing_id), update(command) on public.marketplace_listing_changes to authenticated;

create policy marketplace_listing_changes_read on public.marketplace_listing_changes for select to authenticated using (
  exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
    and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = marketplace_listing_changes.brand_id)))
);
create policy marketplace_listing_changes_create on public.marketplace_listing_changes for insert to authenticated with check (
  exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
    and a.role = 'supplier' and a.brand_id = marketplace_listing_changes.brand_id)
);
create policy marketplace_listing_changes_command on public.marketplace_listing_changes for update to authenticated using (
  exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and (
    (a.role = 'admin' and status = 'pending_review')
    or (a.role = 'supplier' and a.brand_id = marketplace_listing_changes.brand_id and status in ('draft','pending_review','rejected'))))
) with check (
  exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and (
    (a.role = 'admin' and status in ('rejected','applied'))
    or (a.role = 'supplier' and a.brand_id = marketplace_listing_changes.brand_id and status in ('draft','pending_review','rejected','withdrawn'))))
);

create function private.guard_marketplace_listing_change()
returns trigger language plpgsql security invoker set search_path = '' as $function$
declare actor public.marketplace_accounts; listing public.marketplace_listings;
declare action text; payload jsonb; note text;
begin
  select * into actor from public.marketplace_accounts where user_id = (select auth.uid());
  if actor.user_id is null then raise exception 'Marketplace access required' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    select * into listing from public.marketplace_listings where id = new.listing_id;
    if actor.role <> 'supplier' or listing.id is null or listing.status <> 'published' or listing.brand_id <> actor.brand_id then
      raise exception 'Choose a published product from your own brand' using errcode = '42501';
    end if;
    -- Match approval's lock order: an existing proposal first, then its listing.
    perform 1 from public.marketplace_listing_changes where listing_id = new.listing_id
      and status in ('draft','pending_review','rejected') for update;
    if found then raise exception 'An active content update already exists' using errcode = '23505'; end if;
    select * into listing from public.marketplace_listings where id = new.listing_id for share;
    if listing.status <> 'published' then raise exception 'Published product required'; end if;
    new.brand_id := listing.brand_id; new.created_by := actor.user_id;
    new.base_content_version := listing.content_version;
    new.base_content := private.marketplace_listing_content(listing.name,listing.summary,listing.description,listing.details);
    new.proposed_content := new.base_content;
    new.status := 'draft'; new.revision := 1; new.review_note := ''; new.reviewed_by := null;
    new.created_at := now(); new.submitted_at := null; new.reviewed_at := null;
  else
    if (to_jsonb(new) - 'command') is distinct from (to_jsonb(old) - 'command') then
      raise exception 'Use a content update command' using errcode = '42501';
    end if;
    if jsonb_typeof(new.command) is distinct from 'object'
      or (new.command - array['revision','action','data']) <> '{}'::jsonb
      or jsonb_typeof(new.command->'revision') is distinct from 'number'
      or jsonb_typeof(new.command->'action') is distinct from 'string'
      or jsonb_typeof(new.command->'data') is distinct from 'object' then raise exception 'Invalid content update command'; end if;
    if new.command->'revision' <> to_jsonb(old.revision) then raise exception 'Content update changed; refresh before retrying' using errcode = '40001'; end if;
    action := new.command->>'action'; payload := new.command->'data';
    if old.status not in ('draft','pending_review','rejected') then raise exception 'Content update is closed'; end if;
    select * into listing from public.marketplace_listings where id = old.listing_id for update;
    if listing.id is null or listing.status <> 'published' then raise exception 'Published product required'; end if;
    if action in ('save','submit','withdraw') then
      if actor.role <> 'supplier' or actor.brand_id <> old.brand_id then raise exception 'Supplier action required' using errcode = '42501'; end if;
      if action = 'withdraw' then
        if payload <> '{}'::jsonb then raise exception 'Invalid withdrawal data'; end if;
        new.status := 'withdrawn';
      else
        if old.status not in ('draft','rejected') then raise exception 'Content update is locked during review'; end if;
        if action = 'save' then
          if (payload - 'content') <> '{}'::jsonb or not private.valid_marketplace_content(payload->'content',listing.variants) then
            raise exception 'Invalid proposed content';
          end if;
          new.proposed_content := private.marketplace_listing_content(payload->'content'->>'name',payload->'content'->>'summary',payload->'content'->>'description',payload->'content'->'details');
        else
          if payload <> '{}'::jsonb then raise exception 'Invalid submission data'; end if;
          if old.base_content_version <> listing.content_version or old.base_content is distinct from private.marketplace_listing_content(listing.name,listing.summary,listing.description,listing.details) then
            raise exception 'Published content changed; withdraw this update and start a fresh one' using errcode = '40001';
          end if;
          if old.proposed_content = old.base_content then raise exception 'Change at least one content field before submitting'; end if;
          if not private.valid_marketplace_content(old.proposed_content,listing.variants) then raise exception 'Invalid proposed content'; end if;
          new.status := 'pending_review'; new.submitted_at := now();
        end if;
      end if;
    elsif action in ('approve','reject') then
      if actor.role <> 'admin' or old.status <> 'pending_review' then raise exception 'Admin review required' using errcode = '42501'; end if;
      if (payload - 'note') <> '{}'::jsonb or (payload ? 'note' and jsonb_typeof(payload->'note') is distinct from 'string') then raise exception 'Invalid decision data'; end if;
      note := btrim(coalesce(payload->>'note',''));
      if length(note) > 2000 or (action = 'reject' and note = '') then raise exception 'Add a decision note when requesting changes (2000 characters maximum)'; end if;
      if action = 'approve' then
        if old.base_content_version <> listing.content_version or old.base_content is distinct from private.marketplace_listing_content(listing.name,listing.summary,listing.description,listing.details) then
          raise exception 'Published content changed; request a fresh update' using errcode = '40001';
        end if;
        if not private.valid_marketplace_content(old.proposed_content,listing.variants) then raise exception 'Invalid proposed content'; end if;
        new.status := 'applied';
      else new.status := 'rejected'; end if;
      new.review_note := note; new.reviewed_by := actor.user_id; new.reviewed_at := now();
    else raise exception 'Unsupported content update action'; end if;
    new.revision := old.revision + 1;
  end if;
  new.updated_at := now(); new.command := '{}'::jsonb;
  return new;
end;
$function$;
revoke all on function private.guard_marketplace_listing_change() from public, anon;
grant execute on function private.guard_marketplace_listing_change() to authenticated;
create trigger guard_marketplace_listing_change before insert or update on public.marketplace_listing_changes
  for each row execute function private.guard_marketplace_listing_change();

-- An admin can reach a published row only through the validated content command.
drop policy marketplace_listings_update on public.marketplace_listings;
create policy marketplace_listings_update on public.marketplace_listings for update to authenticated using (
  exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and (
    (a.role = 'admin' and status in ('pending_review','published'))
    or (a.role = 'supplier' and a.brand_id = marketplace_listings.brand_id and status in ('draft','rejected','published'))))
) with check (
  exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and (
    (a.role = 'admin' and status in ('published','rejected'))
    or (a.role = 'supplier' and a.brand_id = marketplace_listings.brand_id and status in ('draft','rejected','pending_review','published'))))
);
create or replace function private.guard_marketplace_listing()
returns trigger language plpgsql security invoker set search_path = '' as $function$
declare actor public.marketplace_accounts; change public.marketplace_listing_changes;
begin
  select * into actor from public.marketplace_accounts where user_id = (select auth.uid());
  if actor.user_id is null then raise exception 'Marketplace access required' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    if actor.role <> 'supplier' or new.brand_id <> actor.brand_id or new.status <> 'draft' then raise exception 'Supplier draft required' using errcode = '42501'; end if;
    new.revision := 1; new.content_version := 1; new.content_command := '{}'::jsonb;
    new.created_at := now(); new.submitted_at := null; new.reviewed_at := null;
  else
    if new.id <> old.id or new.slug <> old.slug or new.brand_id <> old.brand_id or new.created_at <> old.created_at then raise exception 'Listing identity cannot change' using errcode = '42501'; end if;
    if actor.role = 'supplier' then
      if actor.brand_id <> old.brand_id then raise exception 'Brand access required' using errcode = '42501'; end if;
      if new.content_version <> old.content_version or new.content_command <> '{}'::jsonb then raise exception 'Content review required' using errcode = '42501'; end if;
      if old.status = 'published' then
        if (to_jsonb(new) - array['variants','revision','updated_at']) is distinct from (to_jsonb(old) - array['variants','revision','updated_at'])
          or (select jsonb_agg(value - 'stock' order by position) from jsonb_array_elements(new.variants) with ordinality as items(value,position))
          is distinct from (select jsonb_agg(value - 'stock' order by position) from jsonb_array_elements(old.variants) with ordinality as items(value,position)) then
          raise exception 'Only stock can change after publication' using errcode = '42501';
        end if;
      else
        if old.status not in ('draft','rejected') or new.status not in (old.status,'pending_review') then raise exception 'Listing is locked' using errcode = '42501'; end if;
        new.reviewed_at := old.reviewed_at;
        new.submitted_at := case when new.status = 'pending_review' then now() else old.submitted_at end;
      end if;
    elsif old.status = 'published' then
      if (to_jsonb(new) - 'content_command') is distinct from (to_jsonb(old) - 'content_command')
        or jsonb_typeof(new.content_command) is distinct from 'object'
        or (new.content_command - array['changeId','revision']) <> '{}'::jsonb then raise exception 'Approved content command required' using errcode = '42501'; end if;
      select * into change from public.marketplace_listing_changes where id = (new.content_command->>'changeId')::uuid;
      if change.id is null or change.status <> 'applied' or change.listing_id <> old.id or change.brand_id <> old.brand_id
        or change.reviewed_by <> actor.user_id or new.content_command->'revision' is distinct from to_jsonb(change.revision)
        or change.base_content_version <> old.content_version
        or change.base_content is distinct from private.marketplace_listing_content(old.name,old.summary,old.description,old.details)
        or not private.valid_marketplace_content(change.proposed_content,old.variants) then raise exception 'Current approved content update required' using errcode = '42501'; end if;
      new.name := change.proposed_content->>'name'; new.summary := change.proposed_content->>'summary';
      new.description := change.proposed_content->>'description'; new.details := change.proposed_content->'details';
      new.content_version := old.content_version + 1; new.content_command := '{}'::jsonb; new.reviewed_at := now();
    else
      if old.status <> 'pending_review' or new.status not in ('published','rejected')
        or (to_jsonb(new) - array['status','revision','updated_at','reviewed_at']) is distinct from (to_jsonb(old) - array['status','revision','updated_at','reviewed_at']) then
        raise exception 'Review decision required' using errcode = '42501';
      end if;
      new.reviewed_at := now();
    end if;
    new.revision := old.revision + 1;
  end if;
  new.updated_at := now(); return new;
end;
$function$;

create function private.apply_marketplace_listing_change()
returns trigger language plpgsql security invoker set search_path = '' as $function$
begin
  if old.status = 'pending_review' and new.status = 'applied' then
    update public.marketplace_listings set content_command = jsonb_build_object('changeId',new.id,'revision',new.revision) where id = new.listing_id;
    if not found then raise exception 'Publication could not be confirmed'; end if;
  end if;
  return new;
end;
$function$;
revoke all on function private.apply_marketplace_listing_change() from public, anon;
grant execute on function private.apply_marketplace_listing_change() to authenticated;
create trigger apply_marketplace_listing_change after update on public.marketplace_listing_changes
  for each row execute function private.apply_marketplace_listing_change();

create function public.create_listing_change(p_id uuid,p_listing_id text)
returns setof public.marketplace_listing_changes language sql security invoker set search_path = '' as $function$
  insert into public.marketplace_listing_changes(id,listing_id) values(p_id,p_listing_id) returning *;
$function$;
create function public.advance_listing_change(p_id uuid,p_revision integer,p_action text,p_data jsonb default '{}'::jsonb)
returns setof public.marketplace_listing_changes language plpgsql security invoker set search_path = '' as $function$
begin
  return query update public.marketplace_listing_changes set command = jsonb_build_object('revision',p_revision,'action',p_action,'data',p_data) where id = p_id returning *;
  if not found then raise exception 'Content update unavailable or closed' using errcode = '42501'; end if;
end;
$function$;
revoke all on function public.create_listing_change(uuid,text),public.advance_listing_change(uuid,integer,text,jsonb) from public,anon;
grant execute on function public.create_listing_change(uuid,text),public.advance_listing_change(uuid,integer,text,jsonb) to authenticated;
commit;
