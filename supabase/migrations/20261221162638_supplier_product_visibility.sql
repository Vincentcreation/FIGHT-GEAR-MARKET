begin;

-- Publication review remains separate from the supplier's temporary shop pause.
alter table public.marketplace_listings
  add column paused boolean not null default false,
  add column visibility_command jsonb not null default '{}'::jsonb,
  add constraint marketplace_pause_published_only check (not paused or status = 'published');

drop policy marketplace_listings_public_read on public.marketplace_listings;
create policy marketplace_listings_public_read on public.marketplace_listings
  for select to anon using (status = 'published' and not paused);
drop policy marketplace_listings_read on public.marketplace_listings;
create policy marketplace_listings_read on public.marketplace_listings for select to authenticated using (
  (status = 'published' and not paused) or exists (
    select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = marketplace_listings.brand_id)))
);

-- New photo links follow the same public visibility rule. Owners/admins keep
-- private access; already-issued short-lived signed links expire normally.
drop policy fgm_photos_public_read on storage.objects;
create policy fgm_photos_public_read on storage.objects for select to anon using (
  bucket_id = 'fgm-product-photos' and exists (
    select 1 from public.marketplace_listings l where l.id = split_part(storage.objects.name,'/',2)
      and l.status = 'published' and not l.paused
      and l.images @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))
);
drop policy fgm_photos_authenticated_read on storage.objects;
create policy fgm_photos_authenticated_read on storage.objects for select to authenticated using (
  bucket_id = 'fgm-product-photos' and (
    exists (select 1 from public.marketplace_listings l where l.id = split_part(storage.objects.name,'/',2)
      and l.status = 'published' and not l.paused
      and l.images @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))
    or exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = split_part(storage.objects.name,'/',1)
        and exists (select 1 from public.marketplace_listings l
          where l.id = split_part(storage.objects.name,'/',2) and l.brand_id = a.brand_id)))))
);

create or replace function private.guard_marketplace_listing()
returns trigger language plpgsql security invoker set search_path = '' as $function$
declare actor public.marketplace_accounts; change public.marketplace_listing_changes;
begin
  select * into actor from public.marketplace_accounts where user_id = (select auth.uid());
  if actor.user_id is null then raise exception 'Marketplace access required' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    if actor.role <> 'supplier' or new.brand_id <> actor.brand_id or new.status <> 'draft' then raise exception 'Supplier draft required' using errcode = '42501'; end if;
    if new.paused or new.visibility_command <> '{}'::jsonb then raise exception 'New drafts cannot carry visibility commands' using errcode = '42501'; end if;
    new.revision := 1; new.content_version := 1; new.content_command := '{}'::jsonb;
    new.created_at := now(); new.submitted_at := null; new.reviewed_at := null;
  else
    if new.id <> old.id or new.slug <> old.slug or new.brand_id <> old.brand_id or new.created_at <> old.created_at then raise exception 'Listing identity cannot change' using errcode = '42501'; end if;
    if actor.role = 'supplier' then
      if actor.brand_id <> old.brand_id then raise exception 'Brand access required' using errcode = '42501'; end if;
      if new.content_version <> old.content_version or new.content_command <> '{}'::jsonb then raise exception 'Content review required' using errcode = '42501'; end if;
      if new.visibility_command <> '{}'::jsonb then
        if old.status <> 'published' then raise exception 'Only published products can change shop visibility' using errcode = '42501'; end if;
        if (to_jsonb(new) - 'visibility_command') is distinct from (to_jsonb(old) - 'visibility_command') then
          raise exception 'Shop visibility must be changed separately' using errcode = '42501';
        end if;
        if jsonb_typeof(new.visibility_command) is distinct from 'object'
          or (new.visibility_command - array['revision','paused']) <> '{}'::jsonb
          or jsonb_typeof(new.visibility_command->'revision') is distinct from 'number'
          or new.visibility_command->'revision' is distinct from to_jsonb(old.revision)
          or jsonb_typeof(new.visibility_command->'paused') is distinct from 'boolean' then
          raise exception 'Product changed or invalid visibility command; refresh before retrying' using errcode = '40001';
        end if;
        new.paused := (new.visibility_command->>'paused')::boolean;
        if new.paused = old.paused then raise exception 'Shop visibility already changed; refresh before retrying' using errcode = '40001'; end if;
        new.visibility_command := '{}'::jsonb;
      elsif old.status = 'published' then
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

-- Creation and pre-acceptance availability checks both reject paused products,
-- including when the buyer is also a supplier who can read the private row.
create or replace function private.delivery_items(p_brand text,p_items jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $function$
declare
  line jsonb; listing public.marketplace_listings; variant jsonb;
  quantity integer; result jsonb := '[]'; seen text[] := '{}'; pair text;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Choose request items.'; end if;
  if jsonb_array_length(p_items) not between 1 and 50 then raise exception 'Choose 1 to 50 request items.'; end if;
  for line in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(line->'productId') is distinct from 'string'
      or jsonb_typeof(line->'variantId') is distinct from 'string'
      or jsonb_typeof(line->'quantity') is distinct from 'number' then raise exception 'Invalid request item.'; end if;
    if length(line->>'productId') not between 1 and 200 or length(line->>'variantId') not between 1 and 100
      or (line->>'quantity')::numeric not between 1 and 99
      or trunc((line->>'quantity')::numeric) <> (line->>'quantity')::numeric then raise exception 'Choose a whole quantity from 1 to 99.'; end if;
    pair := jsonb_build_array(line->>'productId',line->>'variantId')::text;
    if pair = any(seen) then raise exception 'Duplicate request item.'; end if;
    seen := array_append(seen,pair);
    quantity := (line->>'quantity')::integer;
    select * into listing from public.marketplace_listings
      where id = line->>'productId' and brand_id = p_brand and status = 'published' and not paused;
    if not found then raise exception 'A requested product is no longer available.'; end if;
    select value into variant from jsonb_array_elements(listing.variants) where value->>'id' = line->>'variantId';
    if variant is null or (variant->>'stock')::integer < quantity then raise exception 'Stock has changed. Review the cart before continuing.'; end if;
    result := result || jsonb_build_array(jsonb_build_object(
      'productId',listing.id,'variantId',variant->>'id','quantity',quantity,
      'productName',listing.name,'variantLabel',variant->>'label','sku',variant->>'sku',
      'unitPriceUsd',(variant->>'priceUsd')::numeric,
      'lineTotalUsd',round((variant->>'priceUsd')::numeric * quantity,2)));
  end loop;
  return result;
end;
$function$;

create function public.set_listing_visibility(p_listing_id text,p_expected_revision integer,p_paused boolean)
returns setof public.marketplace_listings language plpgsql security invoker set search_path = '' as $function$
begin
  return query update public.marketplace_listings
    set visibility_command = jsonb_build_object('revision',p_expected_revision,'paused',p_paused)
    where id = p_listing_id and status = 'published' returning *;
  if not found then raise exception 'Published product unavailable' using errcode = '42501'; end if;
end;
$function$;
revoke all on function public.set_listing_visibility(text,integer,boolean) from public,anon;
grant execute on function public.set_listing_visibility(text,integer,boolean) to authenticated;
commit;

