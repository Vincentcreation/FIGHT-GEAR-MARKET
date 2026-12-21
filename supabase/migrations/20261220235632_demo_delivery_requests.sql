begin;

-- This workflow is deliberately simulation-only. No payment, address book,
-- stock reservation, carrier purchase or notification is created here.
create table public.marketplace_delivery_requests (
  id uuid primary key,
  buyer_id uuid not null default auth.uid() references auth.users(id),
  brand_id text not null references public.marketplace_brands(id),
  buyer_name text not null check (length(buyer_name) between 1 and 100),
  country text not null check (length(country) between 2 and 100),
  city text not null check (length(city) between 1 and 100),
  postal_code text not null default '' check (length(postal_code) <= 20),
  input_items jsonb not null,
  items jsonb not null default '[]',
  items_subtotal_usd numeric(14,2) not null default 0,
  commission_rate numeric not null check (commission_rate in (0.01,0.02,0.05)),
  shipping_usd numeric(12,2),
  carrier text not null default '',
  eta_min_days integer,
  eta_max_days integer,
  valid_days integer not null default 0,
  duties_note text not null default '',
  supplier_note text not null default '',
  expires_at timestamptz,
  tracking_carrier text not null default '',
  tracking_number text not null default '',
  status text not null default 'requested' check (status in ('requested','quoted','accepted','declined','cancelled','shipped','delivered')),
  revision integer not null default 1 check (revision > 0),
  simulation boolean not null default true check (simulation),
  history jsonb not null default '[]',
  command jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index marketplace_delivery_buyer_created on public.marketplace_delivery_requests (buyer_id,created_at desc);
create index marketplace_delivery_brand_status on public.marketplace_delivery_requests (brand_id,status,created_at desc);
alter table public.marketplace_delivery_requests enable row level security;
revoke all on public.marketplace_delivery_requests from public,anon,authenticated;
grant select on public.marketplace_delivery_requests to authenticated;
-- Callers can only supply request inputs, or a state-machine command.
-- Snapshot prices, ownership, totals, timestamps and history are never writable.
grant insert (id,brand_id,buyer_name,country,city,postal_code,input_items,commission_rate)
  on public.marketplace_delivery_requests to authenticated;
grant update (command) on public.marketplace_delivery_requests to authenticated;
grant all on public.marketplace_delivery_requests to service_role;

create policy marketplace_delivery_read on public.marketplace_delivery_requests
  for select to authenticated using (
    buyer_id = (select auth.uid()) or exists (
      select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = marketplace_delivery_requests.brand_id))
    )
  );
create policy marketplace_delivery_insert on public.marketplace_delivery_requests
  for insert to authenticated with check (buyer_id = (select auth.uid()) and status = 'requested' and simulation);
create policy marketplace_delivery_update on public.marketplace_delivery_requests
  for update to authenticated
  using (buyer_id = (select auth.uid()) or exists (
    select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
    and a.role = 'supplier' and a.brand_id = marketplace_delivery_requests.brand_id
  ))
  with check (simulation and (buyer_id = (select auth.uid()) or exists (
    select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
    and a.role = 'supplier' and a.brand_id = marketplace_delivery_requests.brand_id
  )));

create function private.delivery_items(p_brand text,p_items jsonb)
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
      where id = line->>'productId' and brand_id = p_brand and status = 'published';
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
revoke all on function private.delivery_items(text,jsonb) from public,anon;
grant execute on function private.delivery_items(text,jsonb) to authenticated;

create function private.guard_delivery_request()
returns trigger language plpgsql security invoker set search_path = ''
as $function$
declare
  actor public.marketplace_accounts; action text; data jsonb; who text := 'buyer';
  is_buyer boolean; is_supplier boolean; shipping numeric; lo numeric; hi numeric; days numeric;
begin
  if auth.uid() is null then raise exception 'Sign in to continue.'; end if;
  if tg_op = 'INSERT' then
    new.buyer_name := btrim(new.buyer_name); new.country := btrim(new.country);
    new.city := btrim(new.city); new.postal_code := btrim(new.postal_code);
    new.items := private.delivery_items(new.brand_id,new.input_items);
    select sum((value->>'lineTotalUsd')::numeric) into new.items_subtotal_usd from jsonb_array_elements(new.items);
    if new.items_subtotal_usd > 1000000 then raise exception 'Request subtotal exceeds the demo limit.'; end if;
    new.input_items := '[]'; -- Only the authoritative snapshot is retained.
    new.history := jsonb_build_array(jsonb_build_object('action','request','status','requested','actor','buyer','at',now()));
    return new;
  end if;
  if jsonb_typeof(new.command) is distinct from 'object'
    or jsonb_typeof(new.command->'revision') is distinct from 'number'
    or (new.command->>'revision')::numeric <> old.revision then
    raise exception 'This request changed. Refresh before trying again.';
  end if;
  if jsonb_array_length(old.history) >= 100 then raise exception 'This demo request has reached its update limit.'; end if;
  action := new.command->>'action'; data := new.command->'data';
  if jsonb_typeof(data) is distinct from 'object' then raise exception 'Invalid request action.'; end if;
  select * into actor from public.marketplace_accounts where user_id = (select auth.uid());
  is_buyer := old.buyer_id = auth.uid();
  is_supplier := coalesce(actor.role = 'supplier' and actor.brand_id = old.brand_id,false);
  if action = 'quote' then
    if not is_supplier or old.status not in ('requested','quoted') then raise exception 'Only the supplier can quote an open request.'; end if;
    if jsonb_typeof(data->'shippingUsd') is distinct from 'number'
      or jsonb_typeof(data->'etaMinDays') is distinct from 'number'
      or jsonb_typeof(data->'etaMaxDays') is distinct from 'number'
      or jsonb_typeof(data->'validDays') is distinct from 'number' then raise exception 'Invalid quote amounts or dates.'; end if;
    shipping := (data->>'shippingUsd')::numeric; lo := (data->>'etaMinDays')::numeric;
    hi := (data->>'etaMaxDays')::numeric; days := (data->>'validDays')::numeric;
    if shipping not between 0 and 10000 or round(shipping,2) <> shipping
      or lo not between 1 and 120 or trunc(lo) <> lo or hi not between lo and 120 or trunc(hi) <> hi
      or days not between 1 and 30 or trunc(days) <> days then raise exception 'Invalid quote amounts or dates.'; end if;
    if jsonb_typeof(data->'carrier') is distinct from 'string' or length(btrim(data->>'carrier')) not between 1 and 100
      or jsonb_typeof(data->'dutiesNote') is distinct from 'string' or length(btrim(data->>'dutiesNote')) not between 1 and 1000
      or jsonb_typeof(data->'note') is distinct from 'string' or length(btrim(data->>'note')) > 1000 then raise exception 'Enter a carrier and an import charges note within the field limits.'; end if;
    new.shipping_usd := shipping; new.carrier := btrim(data->>'carrier');
    new.eta_min_days := lo::integer; new.eta_max_days := hi::integer; new.valid_days := days::integer;
    new.duties_note := btrim(data->>'dutiesNote'); new.supplier_note := btrim(data->>'note');
    new.expires_at := now() + make_interval(days => days::integer);
    new.status := 'quoted'; who := 'supplier';
  elsif action = 'decline' then
    if not is_supplier or old.status not in ('requested','quoted') then raise exception 'Only the supplier can decline an open request.'; end if;
    if jsonb_typeof(data->'note') is distinct from 'string' or length(btrim(data->>'note')) not between 1 and 1000 then raise exception 'Enter a decline reason.'; end if;
    new.supplier_note := btrim(data->>'note'); new.status := 'declined'; who := 'supplier';
  elsif action = 'accept' then
    if not is_buyer or old.status <> 'quoted' then raise exception 'Only the buyer can accept an available quote.'; end if;
    if old.expires_at is null or old.expires_at <= now() then raise exception 'This quote has expired. Ask the supplier for a fresh quote.'; end if;
    perform private.delivery_items(old.brand_id,old.items);
    new.status := 'accepted';
  elsif action = 'cancel' then
    if not is_buyer or old.status not in ('requested','quoted') then raise exception 'Only the buyer can cancel an open request.'; end if;
    new.status := 'cancelled';
  elsif action = 'ship' then
    if not is_supplier or old.status <> 'accepted' then raise exception 'Only the supplier can record shipment after demo acceptance.'; end if;
    if jsonb_typeof(data->'carrier') is distinct from 'string' or length(btrim(data->>'carrier')) not between 1 and 100
      or jsonb_typeof(data->'trackingNumber') is distinct from 'string' or length(btrim(data->>'trackingNumber')) not between 1 and 100 then raise exception 'Enter a demo carrier and tracking reference.'; end if;
    new.tracking_carrier := btrim(data->>'carrier'); new.tracking_number := btrim(data->>'trackingNumber');
    new.status := 'shipped'; who := 'supplier';
  elsif action = 'receive' then
    if not is_buyer or old.status <> 'shipped' then raise exception 'Only the buyer can mark a shipped demo order received.'; end if;
    new.status := 'delivered';
  else raise exception 'Unsupported request action.';
  end if;
  new.revision := old.revision + 1; new.updated_at := now(); new.command := '{}';
  new.history := old.history || jsonb_build_array(jsonb_build_object('action',action,'status',new.status,'actor',who,'at',now()));
  return new;
end;
$function$;
revoke all on function private.guard_delivery_request() from public,anon,authenticated;
create trigger guard_delivery_request before insert or update on public.marketplace_delivery_requests
  for each row execute function private.guard_delivery_request();

create function public.create_delivery_request(
  p_id uuid,p_brand_id text,p_buyer_name text,p_country text,p_city text,p_postal_code text,
  p_items jsonb,p_commission_rate numeric
) returns public.marketplace_delivery_requests
language sql security invoker set search_path = '' as $function$
  insert into public.marketplace_delivery_requests (id,brand_id,buyer_name,country,city,postal_code,input_items,commission_rate)
    values (p_id,p_brand_id,p_buyer_name,p_country,p_city,p_postal_code,p_items,p_commission_rate) returning *;
$function$;
create function public.advance_delivery_request(p_id uuid,p_revision integer,p_action text,p_data jsonb)
returns public.marketplace_delivery_requests language plpgsql security invoker set search_path = '' as $function$
declare result public.marketplace_delivery_requests;
begin
  update public.marketplace_delivery_requests
    set command = jsonb_build_object('revision',p_revision,'action',p_action,'data',p_data)
    where id = p_id returning * into result;
  if not found then raise exception 'Request unavailable.'; end if;
  return result;
end;
$function$;
revoke all on function public.create_delivery_request(uuid,text,text,text,text,text,jsonb,numeric),
  public.advance_delivery_request(uuid,integer,text,jsonb) from public,anon;
grant execute on function public.create_delivery_request(uuid,text,text,text,text,text,jsonb,numeric),
  public.advance_delivery_request(uuid,integer,text,jsonb) to authenticated;

commit;
