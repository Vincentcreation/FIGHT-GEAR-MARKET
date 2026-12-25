begin;

alter table public.marketplace_brands
  add column slug text,
  add column tagline text not null default '' check (length(tagline) <= 200),
  add column origin text not null default '' check (length(origin) <= 200),
  add column description text not null default '' check (length(description) <= 5000),
  add column website text not null default '' check (length(website) <= 2048 and (website = '' or website ~ '^https://[^[:space:]/@]+([/?#][^[:space:]]*)?$')),
  add column accent text not null default '#9A1C23' check (accent ~ '^#[0-9A-Fa-f]{6}$');

update public.marketplace_brands set slug = 'nak-muay-forge', tagline = 'Forged for the ring in Bangkok',
  origin = 'Bangkok, Thailand', accent = '#B42318',
  description = 'A fictional workshop brand building dense padding gloves and traditional fight shorts for daily pad work.'
  where id = 'brand-nak-muay-forge';
update public.marketplace_brands set slug = 'siam-strike', tagline = 'Modern Muay Thai kit, clean lines',
  origin = 'Chiang Mai, Thailand', accent = '#0F6E56',
  description = 'A fictional athletic label focused on lighter training gloves, competition shorts, and durable wraps.'
  where id = 'brand-siam-strike';
update public.marketplace_brands set slug = 'rama-ringwear', tagline = 'Camp-tested gear from the South',
  origin = 'Phuket, Thailand', accent = '#1849A9',
  description = 'A fictional camp supplier known for breathable shorts and wraps that stay tight through long sparring rounds.'
  where id = 'brand-rama-ringwear';
-- Deterministic fallback for any brands added through trusted tooling before this migration.
update public.marketplace_brands set slug = 'brand-' || md5(id) where slug is null;
alter table public.marketplace_brands alter column slug set not null;
alter table public.marketplace_brands add constraint marketplace_brand_slug_valid check (slug ~ '^[a-z0-9][a-z0-9-]{0,149}$');
create unique index marketplace_brand_slug_unique on public.marketplace_brands (slug);
create unique index marketplace_brand_name_unique on public.marketplace_brands (lower(btrim(name)));

create table public.marketplace_supplier_applications (
  id uuid primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  brand_name text not null check (length(btrim(brand_name)) between 1 and 200),
  tagline text not null default '' check (length(tagline) <= 200),
  origin text not null check (length(btrim(origin)) between 1 and 200),
  description text not null check (length(btrim(description)) between 1 and 5000),
  website text not null default '' check (length(website) <= 2048 and (website = '' or website ~ '^https://[^[:space:]/@]+([/?#][^[:space:]]*)?$')),
  accent text not null default '#9A1C23' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  contact_name text not null check (length(btrim(contact_name)) between 1 and 200),
  contact_email text not null check (length(contact_email) <= 254 and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  authorized boolean not null check (authorized),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  revision integer not null default 1 check (revision > 0),
  review_note text not null default '' check (length(review_note) <= 2000),
  brand_id text references public.marketplace_brands(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((status = 'approved' and brand_id is not null) or (status <> 'approved' and brand_id is null))
);
create index marketplace_applications_review_queue on public.marketplace_supplier_applications (status, created_at desc);
alter table public.marketplace_supplier_applications enable row level security;
revoke all on public.marketplace_supplier_applications from public, anon, authenticated;
grant select, insert, update on public.marketplace_supplier_applications to authenticated;
grant all on public.marketplace_supplier_applications to service_role;

create policy marketplace_applications_read on public.marketplace_supplier_applications
  for select to authenticated using (
    user_id = (select auth.uid()) or exists (
      select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and a.role = 'admin'
    )
  );
create policy marketplace_applications_create on public.marketplace_supplier_applications
  for insert to authenticated with check (
    user_id = (select auth.uid()) and status = 'pending' and not exists (
      select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
    )
  );
create policy marketplace_applications_resubmit on public.marketplace_supplier_applications
  for update to authenticated using (
    user_id = (select auth.uid()) and status = 'rejected' and not exists (
      select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
    )
  ) with check (user_id = (select auth.uid()) and status = 'pending' and brand_id is null);

create function private.guard_supplier_application()
returns trigger language plpgsql security invoker set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.user_id is distinct from (select auth.uid()) or new.status <> 'pending' or new.brand_id is not null then
      raise exception 'Own application required' using errcode = '42501';
    end if;
    new.revision := 1;
    new.created_at := now();
    new.reviewed_at := null;
    new.review_note := '';
  else
    if new.id <> old.id or new.user_id <> old.user_id or new.created_at <> old.created_at then
      raise exception 'Application identity cannot change' using errcode = '42501';
    end if;
    if exists (select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and a.role = 'admin') then
      if old.status <> 'pending' or new.status not in ('approved', 'rejected')
        or (to_jsonb(new) - array['status','revision','updated_at','reviewed_at','review_note','brand_id'])
          is distinct from (to_jsonb(old) - array['status','revision','updated_at','reviewed_at','review_note','brand_id']) then
        raise exception 'Review decision required' using errcode = '42501';
      end if;
      if new.status = 'approved' and new.brand_id is distinct from ('brand-' || old.id::text) then
        raise exception 'Application brand required' using errcode = '42501';
      end if;
      new.reviewed_at := now();
    else
      if old.user_id is distinct from (select auth.uid()) or old.status <> 'rejected' or new.status <> 'pending' then
        raise exception 'Application is locked' using errcode = '42501';
      end if;
      new.reviewed_at := null;
      new.review_note := '';
      new.brand_id := null;
    end if;
    new.revision := old.revision + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$function$;
revoke all on function private.guard_supplier_application() from public, anon, authenticated;
create trigger guard_supplier_application before insert or update on public.marketplace_supplier_applications
  for each row execute function private.guard_supplier_application();

-- This narrow privileged operation provisions a supplier account without granting
-- browser clients INSERT/UPDATE on marketplace_accounts or marketplace_brands.
-- It checks the caller against the database, never user-editable JWT metadata.
create function private.review_supplier_application(
  p_application_id uuid, p_expected_revision integer, p_decision text, p_review_note text
) returns setof public.marketplace_supplier_applications
language plpgsql security definer set search_path = ''
as $function$
declare application public.marketplace_supplier_applications;
declare new_brand_id text;
declare new_slug text;
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid()) and a.role = 'admin'
  ) then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('approved', 'rejected')
    or length(coalesce(p_review_note, '')) > 2000
    or (p_decision = 'rejected' and length(btrim(coalesce(p_review_note, ''))) = 0) then
    raise exception 'Valid decision and review note required' using errcode = '22023';
  end if;
  select * into application from public.marketplace_supplier_applications
    where id = p_application_id and revision = p_expected_revision and status = 'pending' for update;
  if not found then raise exception 'Application changed; refresh before reviewing' using errcode = '40001'; end if;
  if p_decision = 'approved' then
    if exists (select 1 from public.marketplace_accounts where user_id = application.user_id) then
      raise exception 'Applicant already has marketplace access' using errcode = '23505';
    end if;
    new_brand_id := 'brand-' || application.id::text;
    new_slug := coalesce(nullif(left(btrim(regexp_replace(lower(application.brand_name), '[^a-z0-9]+', '-', 'g'), '-'), 72), ''), 'brand') || '-' || application.id::text;
    insert into public.marketplace_brands (id, name, slug, tagline, origin, description, website, accent)
      values (new_brand_id, application.brand_name, new_slug, application.tagline, application.origin, application.description, application.website, application.accent);
    insert into public.marketplace_accounts (user_id, role, name, brand_id)
      values (application.user_id, 'supplier', application.contact_name, new_brand_id);
  end if;
  update public.marketplace_supplier_applications set status = p_decision, review_note = btrim(coalesce(p_review_note, '')), brand_id = new_brand_id
    where id = application.id returning * into application;
  return next application;
end;
$function$;
revoke all on function private.review_supplier_application(uuid, integer, text, text) from public, anon;
grant execute on function private.review_supplier_application(uuid, integer, text, text) to authenticated;

create function public.review_supplier_application(
  p_application_id uuid, p_expected_revision integer, p_decision text, p_review_note text default ''
) returns setof public.marketplace_supplier_applications
language sql security invoker set search_path = ''
as $function$
  select * from private.review_supplier_application(p_application_id, p_expected_revision, p_decision, p_review_note);
$function$;
revoke all on function public.review_supplier_application(uuid, integer, text, text) from public, anon;
grant execute on function public.review_supplier_application(uuid, integer, text, text) to authenticated;

commit;
