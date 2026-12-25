begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.marketplace_brands (
  id text primary key,
  name text not null
);

insert into public.marketplace_brands (id, name) values
  ('brand-nak-muay-forge', 'Nak Muay Forge'),
  ('brand-siam-strike', 'Siam Strike Co.'),
  ('brand-rama-ringwear', 'Rama Ringwear');

create table public.marketplace_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('supplier', 'admin')),
  name text not null check (length(btrim(name)) between 1 and 200),
  brand_id text references public.marketplace_brands (id),
  check ((role = 'supplier' and brand_id is not null) or (role = 'admin' and brand_id is null))
);

create function private.valid_marketplace_variants(variants jsonb)
returns boolean
language plpgsql immutable
set search_path = ''
as $function$
declare item jsonb;
begin
  if jsonb_typeof(variants) <> 'array' then return false; end if;
  if jsonb_array_length(variants) not between 1 and 100 then return false; end if;
  for item in select value from jsonb_array_elements(variants) loop
    if not (item ?& array['id', 'label', 'sku', 'priceUsd', 'stock']) then return false; end if;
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

revoke all on function private.valid_marketplace_variants(jsonb) from public, anon;
grant execute on function private.valid_marketplace_variants(jsonb) to authenticated;

create table public.marketplace_listings (
  id text primary key,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,149}$'),
  brand_id text not null references public.marketplace_brands (id),
  name text not null check (length(btrim(name)) between 1 and 200),
  summary text not null default '' check (length(summary) <= 500),
  description text not null default '' check (length(description) <= 10000),
  category text not null check (category in ('gloves', 'shorts', 'hand-wraps')),
  color text not null default '#9A1C23' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  variant_kind text not null check (variant_kind in ('weight', 'size', 'length')),
  variants jsonb not null check (private.valid_marketplace_variants(variants)),
  status text not null default 'draft' check (status in ('draft', 'pending_review', 'published', 'rejected')),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  check (
    (category = 'gloves' and variant_kind = 'weight')
    or (category = 'shorts' and variant_kind = 'size')
    or (category = 'hand-wraps' and variant_kind = 'length')
  )
);

create index marketplace_listings_brand_status on public.marketplace_listings (brand_id, status);
create index marketplace_listings_status_created on public.marketplace_listings (status, created_at desc);

-- Review comments have their own access rules, including after publication.
create table public.marketplace_review_notes (
  listing_id text primary key references public.marketplace_listings (id) on delete cascade,
  note text not null check (length(note) <= 2000)
);

alter table public.marketplace_brands enable row level security;
alter table public.marketplace_accounts enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.marketplace_review_notes enable row level security;

revoke all on public.marketplace_brands, public.marketplace_accounts,
  public.marketplace_listings, public.marketplace_review_notes from public, anon, authenticated;
grant select on public.marketplace_brands, public.marketplace_listings to anon, authenticated;
grant select on public.marketplace_accounts, public.marketplace_review_notes to authenticated;
grant insert, update on public.marketplace_listings to authenticated;
grant insert, update on public.marketplace_review_notes to authenticated;
grant all on public.marketplace_brands, public.marketplace_accounts,
  public.marketplace_listings, public.marketplace_review_notes to service_role;

create policy marketplace_brands_read on public.marketplace_brands
  for select to anon, authenticated using (true);

create policy marketplace_accounts_own on public.marketplace_accounts
  for select to authenticated using (user_id = (select auth.uid()));

create policy marketplace_listings_public_read on public.marketplace_listings
  for select to anon using (status = 'published');

create policy marketplace_listings_read on public.marketplace_listings
  for select to authenticated using (
    status = 'published' or exists (
      select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or a.brand_id = marketplace_listings.brand_id)
    )
  );

create policy marketplace_listings_create on public.marketplace_listings
  for insert to authenticated with check (
    status = 'draft' and exists (
      select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and a.role = 'supplier' and a.brand_id = marketplace_listings.brand_id
    )
  );

create policy marketplace_listings_update on public.marketplace_listings
  for update to authenticated using (
    exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and ((a.role = 'admin' and status = 'pending_review')
      or (a.role = 'supplier' and a.brand_id = marketplace_listings.brand_id and status in ('draft', 'rejected'))))
  ) with check (
    exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and ((a.role = 'admin' and status in ('published', 'rejected'))
      or (a.role = 'supplier' and a.brand_id = marketplace_listings.brand_id and status in ('draft', 'rejected', 'pending_review'))))
  );

create policy marketplace_review_notes_read on public.marketplace_review_notes
  for select to authenticated using (
    exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or exists (
        select 1 from public.marketplace_listings l
        where l.id = marketplace_review_notes.listing_id and l.brand_id = a.brand_id
      )))
  );

create policy marketplace_review_notes_create on public.marketplace_review_notes
  for insert to authenticated with check (
    exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and a.role = 'admin')
  );

create policy marketplace_review_notes_update on public.marketplace_review_notes
  for update to authenticated
  using (exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and a.role = 'admin'))
  with check (exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and a.role = 'admin'));

create function private.guard_marketplace_listing()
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
      if actor.brand_id <> old.brand_id or old.status not in ('draft', 'rejected')
        or new.status not in (old.status, 'pending_review') then
        raise exception 'Listing is locked' using errcode = '42501';
      end if;
      new.reviewed_at := old.reviewed_at;
      new.submitted_at := case when new.status = 'pending_review' then now() else old.submitted_at end;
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

revoke all on function private.guard_marketplace_listing() from public, anon, authenticated;

create trigger guard_marketplace_listing
  before insert or update on public.marketplace_listings
  for each row execute function private.guard_marketplace_listing();

create function public.review_marketplace_listing(
  p_listing_id text, p_expected_revision integer, p_decision text, p_review_note text default ''
)
returns setof public.marketplace_listings
language plpgsql
security invoker
set search_path = ''
as $function$
declare result public.marketplace_listings;
begin
  if not exists (select 1 from public.marketplace_accounts where user_id = (select auth.uid()) and role = 'admin') then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_decision not in ('published', 'rejected') or p_decision is null then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;
  update public.marketplace_listings set status = p_decision
    where id = p_listing_id and revision = p_expected_revision and status = 'pending_review'
    returning * into result;
  if not found then
    raise exception 'Listing changed; refresh before reviewing' using errcode = '40001';
  end if;
  insert into public.marketplace_review_notes (listing_id, note)
    values (p_listing_id, coalesce(p_review_note, ''))
    on conflict on constraint marketplace_review_notes_pkey do update set note = excluded.note;
  return next result;
end;
$function$;

revoke all on function public.review_marketplace_listing(text, integer, text, text) from public, anon;
grant execute on function public.review_marketplace_listing(text, integer, text, text) to authenticated;

commit;
