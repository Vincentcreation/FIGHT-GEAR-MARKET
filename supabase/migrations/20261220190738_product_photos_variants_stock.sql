begin;

-- Validate each variant as an object, including requests sent outside the UI.
create or replace function private.valid_marketplace_variants(variants jsonb)
returns boolean
language plpgsql immutable
set search_path = ''
as $function$
declare item jsonb;
begin
  if jsonb_typeof(variants) <> 'array' then return false; end if;
  if jsonb_array_length(variants) not between 1 and 100 then return false; end if;
  for item in select value from jsonb_array_elements(variants) loop
    if jsonb_typeof(item) <> 'object' or not (item ?& array['id', 'label', 'sku', 'priceUsd', 'stock']) then return false; end if;
    if jsonb_typeof(item->'id') <> 'string'
      or jsonb_typeof(item->'label') <> 'string'
      or jsonb_typeof(item->'sku') <> 'string'
      or jsonb_typeof(item->'priceUsd') <> 'number'
      or jsonb_typeof(item->'stock') <> 'number' then return false; end if;
    if length(btrim(item->>'id')) not between 1 and 100
      or length(btrim(item->>'label')) not between 1 and 100
      or length(btrim(item->>'sku')) not between 1 and 100 then return false; end if;
    if (item->>'priceUsd')::numeric not between 0.01 and 1000000
      or round((item->>'priceUsd')::numeric, 2) <> (item->>'priceUsd')::numeric
      or (item->>'stock')::numeric not between 0 and 1000000
      or trunc((item->>'stock')::numeric) <> (item->>'stock')::numeric then return false; end if;
  end loop;
  return not exists (
    select 1 from jsonb_array_elements(variants)
    group by value->>'id' having count(*) > 1
  );
end;
$function$;

create function private.valid_marketplace_images(images jsonb, brand text, listing text)
returns boolean
language plpgsql immutable
set search_path = ''
as $function$
declare item jsonb;
declare prefix text := brand || '/' || listing || '/';
begin
  if jsonb_typeof(images) <> 'array' then return false; end if;
  if jsonb_array_length(images) > 6 then return false; end if;
  for item in select value from jsonb_array_elements(images) loop
    if jsonb_typeof(item) <> 'object' or not (item ?& array['path', 'alt'])
      or jsonb_typeof(item->'path') <> 'string' or jsonb_typeof(item->'alt') <> 'string' then return false; end if;
    if left(item->>'path', length(prefix)) <> prefix
      or substring(item->>'path' from length(prefix) + 1) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
      or length(item->>'alt') > 200 then return false; end if;
  end loop;
  return not exists (
    select 1 from jsonb_array_elements(images) group by value->>'path' having count(*) > 1
  );
end;
$function$;
revoke all on function private.valid_marketplace_images(jsonb, text, text) from public, anon;
grant execute on function private.valid_marketplace_images(jsonb, text, text) to authenticated;

alter table public.marketplace_listings add column images jsonb not null default '[]'::jsonb;
alter table public.marketplace_listings add constraint marketplace_images_valid
  check (private.valid_marketplace_images(images, brand_id, id));

-- Published content stays reviewed; suppliers may only change variant stock.
drop policy marketplace_listings_update on public.marketplace_listings;
create policy marketplace_listings_update on public.marketplace_listings
  for update to authenticated using (
    exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and ((a.role = 'admin' and status = 'pending_review')
      or (a.role = 'supplier' and a.brand_id = marketplace_listings.brand_id and status in ('draft', 'rejected', 'published'))))
  ) with check (
    exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and ((a.role = 'admin' and status in ('published', 'rejected'))
      or (a.role = 'supplier' and a.brand_id = marketplace_listings.brand_id and status in ('draft', 'rejected', 'pending_review', 'published'))))
  );

create or replace function private.guard_marketplace_listing()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare actor public.marketplace_accounts;
begin
  select * into actor from public.marketplace_accounts where user_id = (select auth.uid());
  if actor.user_id is null then
    raise exception 'Marketplace access required' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if actor.role <> 'supplier' or new.brand_id <> actor.brand_id or new.status <> 'draft' then
      raise exception 'Supplier draft required' using errcode = '42501';
    end if;
    new.revision := 1;
    new.created_at := now();
    new.submitted_at := null;
    new.reviewed_at := null;
  else
    if new.id <> old.id or new.slug <> old.slug or new.brand_id <> old.brand_id
      or new.created_at <> old.created_at then
      raise exception 'Listing identity cannot change' using errcode = '42501';
    end if;
    if actor.role = 'supplier' then
      if actor.brand_id <> old.brand_id then
        raise exception 'Brand access required' using errcode = '42501';
      end if;
      if old.status = 'published' then
        if (to_jsonb(new) - array['variants', 'revision', 'updated_at'])
             is distinct from (to_jsonb(old) - array['variants', 'revision', 'updated_at'])
          or (select jsonb_agg(value - 'stock' order by position)
              from jsonb_array_elements(new.variants) with ordinality as items(value, position))
             is distinct from (select jsonb_agg(value - 'stock' order by position)
              from jsonb_array_elements(old.variants) with ordinality as items(value, position)) then
          raise exception 'Only stock can change after publication' using errcode = '42501';
        end if;
      else
        if old.status not in ('draft', 'rejected') or new.status not in (old.status, 'pending_review') then
          raise exception 'Listing is locked' using errcode = '42501';
        end if;
        new.reviewed_at := old.reviewed_at;
        new.submitted_at := case when new.status = 'pending_review' then now() else old.submitted_at end;
      end if;
    else
      if old.status <> 'pending_review' or new.status not in ('published', 'rejected')
        or (to_jsonb(new) - array['status', 'revision', 'updated_at', 'reviewed_at'])
           is distinct from (to_jsonb(old) - array['status', 'revision', 'updated_at', 'reviewed_at']) then
        raise exception 'Review decision required' using errcode = '42501';
      end if;
      new.reviewed_at := now();
    end if;
    new.revision := old.revision + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$function$;

-- Immutable objects: each upload gets a new path, never an overwrite.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fgm-product-photos', 'fgm-product-photos', false, 2097152, array['image/webp']);

create policy fgm_photos_public_read on storage.objects
  for select to anon using (
    bucket_id = 'fgm-product-photos' and exists (
      select 1 from public.marketplace_listings l
      where l.id = split_part(storage.objects.name, '/', 2) and l.status = 'published'
        and l.images @> jsonb_build_array(jsonb_build_object('path', storage.objects.name))
    )
  );

create policy fgm_photos_authenticated_read on storage.objects
  for select to authenticated using (
    bucket_id = 'fgm-product-photos' and (
      exists (select 1 from public.marketplace_listings l
        where l.id = split_part(storage.objects.name, '/', 2) and l.status = 'published'
          and l.images @> jsonb_build_array(jsonb_build_object('path', storage.objects.name)))
      or exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
        and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = split_part(storage.objects.name, '/', 1)
          and exists (select 1 from public.marketplace_listings l
            where l.id = split_part(storage.objects.name, '/', 2) and l.brand_id = a.brand_id))))
    )
  );

create policy fgm_photos_upload on storage.objects
  for insert to authenticated with check (
    bucket_id = 'fgm-product-photos'
    and name ~ '^[a-z0-9-]+/[a-z0-9-]+/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
    and exists (select 1 from public.marketplace_accounts a
      join public.marketplace_listings l on l.brand_id = a.brand_id
      where a.user_id = (select auth.uid()) and a.role = 'supplier'
        and a.brand_id = split_part(storage.objects.name, '/', 1)
        and l.id = split_part(storage.objects.name, '/', 2) and l.status in ('draft', 'rejected'))
  );

-- Detach first. Attached files cannot be deleted, including after publication.
create policy fgm_photos_delete_unused on storage.objects
  for delete to authenticated using (
    bucket_id = 'fgm-product-photos'
    and not exists (select 1 from public.marketplace_listings l
      where l.id = split_part(storage.objects.name, '/', 2)
        and l.images @> jsonb_build_array(jsonb_build_object('path', storage.objects.name)))
    and exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = split_part(storage.objects.name, '/', 1)
        and exists (select 1 from public.marketplace_listings l
          where l.id = split_part(storage.objects.name, '/', 2) and l.brand_id = a.brand_id))))
  );

commit;
