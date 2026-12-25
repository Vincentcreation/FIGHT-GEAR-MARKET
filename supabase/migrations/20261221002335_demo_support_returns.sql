begin;

-- Private case management for the simulated delivery workflow only.
-- No refund, replacement shipment, notification or inventory write is performed.
create table public.marketplace_support_cases (
  id uuid primary key,
  delivery_id uuid not null references public.marketplace_delivery_requests(id),
  buyer_id uuid not null default auth.uid() references auth.users(id),
  brand_id text not null references public.marketplace_brands(id),
  kind text not null check (kind in ('issue','return')),
  reason text not null check (reason in ('delivery','damaged','wrong_item','size_fit','changed_mind','other')),
  description text not null check (length(description) between 10 and 2000),
  selected_items jsonb not null default '[]',
  items jsonb not null default '[]',
  status text not null default 'open' check (status in ('open','under_review','waiting_on_buyer','return_authorized','return_in_transit','resolved','withdrawn')),
  escalated boolean not null default false,
  return_instructions text not null default '',
  return_shipping text check (return_shipping in ('buyer','supplier')),
  return_carrier text not null default '',
  return_tracking text not null default '',
  resolution text check (resolution in ('information','replacement_demo','refund_demo','declined')),
  history jsonb not null default '[]',
  revision integer not null default 1 check (revision > 0),
  simulation boolean not null default true check (simulation),
  command jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index marketplace_support_one_active on public.marketplace_support_cases (delivery_id)
  where status not in ('resolved','withdrawn');
create index marketplace_support_buyer_created on public.marketplace_support_cases (buyer_id,created_at desc);
create index marketplace_support_brand_status on public.marketplace_support_cases (brand_id,status,updated_at desc);
create index marketplace_support_escalated on public.marketplace_support_cases (updated_at desc)
  where escalated and status not in ('resolved','withdrawn');

alter table public.marketplace_support_cases enable row level security;
revoke all on public.marketplace_support_cases from public,anon,authenticated;
grant select on public.marketplace_support_cases to authenticated;
grant insert (id,delivery_id,kind,reason,description,selected_items) on public.marketplace_support_cases to authenticated;
grant update (command) on public.marketplace_support_cases to authenticated;
grant all on public.marketplace_support_cases to service_role;

create policy marketplace_support_read on public.marketplace_support_cases
  for select to authenticated using (buyer_id = (select auth.uid()) or exists (
    select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = marketplace_support_cases.brand_id))
  ));
create policy marketplace_support_insert on public.marketplace_support_cases
  for insert to authenticated with check (buyer_id = (select auth.uid()) and status = 'open' and simulation);
create policy marketplace_support_update on public.marketplace_support_cases
  for update to authenticated
  using (buyer_id = (select auth.uid()) or exists (
    select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = marketplace_support_cases.brand_id))
  ))
  with check (simulation and (buyer_id = (select auth.uid()) or exists (
    select 1 from public.marketplace_accounts a where a.user_id = (select auth.uid())
      and (a.role = 'admin' or (a.role = 'supplier' and a.brand_id = marketplace_support_cases.brand_id))
  )));

create function private.support_items(p_original jsonb,p_selected jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $function$
declare line jsonb; original jsonb; qty numeric; pair text; seen text[] := '{}'; result jsonb := '[]';
begin
  if jsonb_typeof(p_selected) is distinct from 'array' then raise exception 'Select return items.'; end if;
  if jsonb_array_length(p_selected) not between 1 and 50 then raise exception 'Select 1 to 50 return variants.'; end if;
  for line in select value from jsonb_array_elements(p_selected) loop
    if jsonb_typeof(line->'productId') is distinct from 'string'
      or jsonb_typeof(line->'variantId') is distinct from 'string'
      or jsonb_typeof(line->'quantity') is distinct from 'number' then raise exception 'Invalid return item.'; end if;
    qty := (line->>'quantity')::numeric;
    if qty not between 1 and 99 or trunc(qty) <> qty then raise exception 'Choose a whole return quantity from 1 to 99.'; end if;
    pair := jsonb_build_array(line->>'productId',line->>'variantId')::text;
    if pair = any(seen) then raise exception 'Select each variant only once.'; end if;
    seen := array_append(seen,pair);
    select value into original from jsonb_array_elements(p_original)
      where value->>'productId' = line->>'productId' and value->>'variantId' = line->>'variantId';
    if original is null or qty > (original->>'quantity')::numeric then raise exception 'Return quantities cannot exceed the original order.'; end if;
    result := result || jsonb_build_array(original || jsonb_build_object('quantity',qty::integer,
      'lineTotalUsd',round((original->>'unitPriceUsd')::numeric * qty,2)));
  end loop;
  return result;
end;
$function$;
revoke all on function private.support_items(jsonb,jsonb) from public,anon;
grant execute on function private.support_items(jsonb,jsonb) to authenticated;

create function private.guard_support_case()
returns trigger language plpgsql security invoker set search_path = '' as $function$
declare
  delivery public.marketplace_delivery_requests; actor public.marketplace_accounts;
  action text; data jsonb; body text; who text; buyer boolean; staff boolean; review boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to continue.'; end if;
  if tg_op = 'INSERT' then
    select * into delivery from public.marketplace_delivery_requests where id = new.delivery_id;
    if not found or delivery.buyer_id <> auth.uid() or not delivery.simulation then raise exception 'Only the buyer can open a case for this demo order.'; end if;
    if delivery.status not in ('accepted','shipped','delivered') then raise exception 'Support opens after a demo order is confirmed.'; end if;
    if new.kind = 'return' and delivery.status <> 'delivered' then raise exception 'Mark the demo order received before requesting a return.'; end if;
    if new.kind = 'return' then new.items := private.support_items(delivery.items,new.selected_items);
    elsif new.kind = 'issue' then
      if new.selected_items is distinct from '[]'::jsonb then raise exception 'Order issues use the original order items.'; end if;
      new.items := delivery.items;
    else raise exception 'Choose a supported case type.';
    end if;
    new.buyer_id := delivery.buyer_id; new.brand_id := delivery.brand_id;
    new.description := btrim(new.description); new.selected_items := '[]';
    new.history := jsonb_build_array(jsonb_build_object('action','open','author','buyer','body',new.description,'at',now()));
    return new;
  end if;
  if jsonb_typeof(new.command) is distinct from 'object'
    or jsonb_typeof(new.command->'revision') is distinct from 'number'
    or (new.command->>'revision')::numeric <> old.revision then raise exception 'This case changed. Refresh before trying again.'; end if;
  if old.status in ('resolved','withdrawn') then raise exception 'This case is closed. Open a new case from the order if you still need help.'; end if;
  action := new.command->>'action'; data := new.command->'data';
  if jsonb_typeof(data) is distinct from 'object' then raise exception 'Invalid support action.'; end if;
  if jsonb_array_length(old.history) >= 100 or (jsonb_array_length(old.history) >= 99 and action not in ('resolve','withdraw')) then raise exception 'This case has reached its reply limit. The supplier or FGM team can resolve it.'; end if;
  select * into actor from public.marketplace_accounts where user_id = (select auth.uid());
  buyer := old.buyer_id = auth.uid();
  staff := coalesce(actor.role = 'admin' or (actor.role = 'supplier' and actor.brand_id = old.brand_id),false);
  review := old.status in ('open','under_review','waiting_on_buyer');
  who := case when actor.role = 'admin' then 'admin' when staff then 'supplier' else 'buyer' end;
  if not buyer and not staff then raise exception 'Support case unavailable.'; end if;
  if action in ('reply','request_info','authorize_return','resolve','escalate') then
    if jsonb_typeof(data->'message') is distinct from 'string' then raise exception 'Enter a support message.'; end if;
    body := btrim(data->>'message');
    if length(body) not between (case when action = 'reply' then 1 else 10 end) and 2000 then raise exception 'Enter a message within the field limits.'; end if;
  end if;
  if action = 'reply' then
    if (buyer and old.status = 'waiting_on_buyer') or (staff and old.status = 'open') then new.status := 'under_review'; end if;
  elsif action = 'request_info' then
    if not staff or not review then raise exception 'Only the supplier or FGM team can request details during review.'; end if;
    new.status := 'waiting_on_buyer';
  elsif action = 'authorize_return' then
    if not staff or not review or old.kind <> 'return' then raise exception 'Only return cases under review can be authorized by the supplier or FGM team.'; end if;
    if jsonb_typeof(data->'shipping') is distinct from 'string' or data->>'shipping' not in ('buyer','supplier') then raise exception 'Specify who pays demo return shipping.'; end if;
    new.return_instructions := body; new.return_shipping := data->>'shipping'; new.status := 'return_authorized';
  elsif action = 'record_return' then
    if not buyer or old.status <> 'return_authorized' then raise exception 'Only the buyer can record an authorized demo return.'; end if;
    if jsonb_typeof(data->'carrier') is distinct from 'string' or length(btrim(data->>'carrier')) not between 1 and 100
      or jsonb_typeof(data->'trackingNumber') is distinct from 'string' or length(btrim(data->>'trackingNumber')) not between 1 and 100 then raise exception 'Enter a fictional return carrier and tracking reference.'; end if;
    new.return_carrier := btrim(data->>'carrier'); new.return_tracking := btrim(data->>'trackingNumber');
    new.status := 'return_in_transit'; body := 'Buyer recorded a fictional return tracking reference.'; who := 'buyer';
  elsif action = 'resolve' then
    if not staff then raise exception 'Only the supplier or FGM team can resolve this case.'; end if;
    if jsonb_typeof(data->'resolution') is distinct from 'string' or data->>'resolution' not in ('information','replacement_demo','refund_demo','declined') then raise exception 'Choose a supported demo outcome.'; end if;
    new.resolution := data->>'resolution'; new.status := 'resolved';
  elsif action = 'withdraw' then
    if not buyer or old.status = 'return_in_transit' then raise exception 'Only the buyer can withdraw before return tracking is recorded.'; end if;
    new.status := 'withdrawn'; body := 'Buyer withdrew this demo case.'; who := 'buyer';
  elsif action = 'escalate' then
    if not buyer or old.escalated then raise exception 'Only the buyer can request one FGM review for an active case.'; end if;
    new.escalated := true; who := 'buyer';
  else raise exception 'Unsupported support action.';
  end if;
  new.revision := old.revision + 1; new.updated_at := now(); new.command := '{}';
  new.history := old.history || jsonb_build_array(jsonb_build_object('action',action,'author',who,'body',body,'at',now()));
  return new;
end;
$function$;
revoke all on function private.guard_support_case() from public,anon,authenticated;
create trigger guard_support_case before insert or update on public.marketplace_support_cases
  for each row execute function private.guard_support_case();

create function public.create_support_case(p_id uuid,p_delivery_id uuid,p_kind text,p_reason text,p_description text,p_items jsonb)
returns public.marketplace_support_cases language sql security invoker set search_path = '' as $function$
  insert into public.marketplace_support_cases (id,delivery_id,kind,reason,description,selected_items)
    values (p_id,p_delivery_id,p_kind,p_reason,p_description,p_items) returning *;
$function$;
create function public.advance_support_case(p_id uuid,p_revision integer,p_action text,p_data jsonb)
returns public.marketplace_support_cases language plpgsql security invoker set search_path = '' as $function$
declare result public.marketplace_support_cases;
begin
  update public.marketplace_support_cases set command = jsonb_build_object('revision',p_revision,'action',p_action,'data',p_data)
    where id = p_id returning * into result;
  if not found then raise exception 'Support case unavailable.'; end if;
  return result;
end;
$function$;
revoke all on function public.create_support_case(uuid,uuid,text,text,text,jsonb),public.advance_support_case(uuid,integer,text,jsonb) from public,anon;
grant execute on function public.create_support_case(uuid,uuid,text,text,text,jsonb),public.advance_support_case(uuid,integer,text,jsonb) to authenticated;

commit;
