begin;

create function private.valid_marketplace_details(details jsonb, variants jsonb)
returns boolean
language plpgsql immutable security invoker
set search_path = ''
as $function$
declare specs jsonb; guide jsonb; item jsonb; col jsonb; cell jsonb; size_row jsonb; field text;
begin
  if jsonb_typeof(details) is distinct from 'object'
    or (details - array['specifications','careInstructions','fitNotes','sizeGuide']) <> '{}'::jsonb then return false; end if;
  specs := coalesce(details->'specifications', '[]'::jsonb);
  if jsonb_typeof(specs) is distinct from 'array' then return false; end if;
  if jsonb_array_length(specs) > 8 then return false; end if;
  for item in select value from jsonb_array_elements(specs) loop
    if jsonb_typeof(item) is distinct from 'object'
      or (item - array['label','value']) <> '{}'::jsonb
      or jsonb_typeof(item->'label') is distinct from 'string'
      or jsonb_typeof(item->'value') is distinct from 'string' then return false; end if;
    if length(item->>'label') > 60 or length(btrim(item->>'label')) < 1
      or length(item->>'value') > 250 or length(btrim(item->>'value')) < 1 then return false; end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(specs) group by lower(btrim(value->>'label')) having count(*) > 1) then return false; end if;
  foreach field in array array['careInstructions','fitNotes'] loop
    if details ? field then
      if jsonb_typeof(details->field) is distinct from 'string' then return false; end if;
      if length(details->>field) > (case when field = 'careInstructions' then 2000 else 1500 end) then return false; end if;
    end if;
  end loop;
  guide := coalesce(details->'sizeGuide', 'null'::jsonb);
  if guide = 'null'::jsonb then return true; end if;
  if jsonb_typeof(guide) is distinct from 'object'
    or (guide - array['basis','instructions','columns','rows']) <> '{}'::jsonb
    or jsonb_typeof(guide->'basis') is distinct from 'string'
    or guide->>'basis' not in ('body','product') then return false; end if;
  if guide ? 'instructions' then
    if jsonb_typeof(guide->'instructions') is distinct from 'string'
      or length(guide->>'instructions') > 1000 then return false; end if;
  end if;
  if jsonb_typeof(guide->'columns') is distinct from 'array' then return false; end if;
  if jsonb_array_length(guide->'columns') not between 1 and 4 then return false; end if;
  for col in select value from jsonb_array_elements(guide->'columns') loop
    if jsonb_typeof(col) is distinct from 'object'
      or (col - array['name','unit']) <> '{}'::jsonb
      or jsonb_typeof(col->'name') is distinct from 'string'
      or jsonb_typeof(col->'unit') is distinct from 'string' then return false; end if;
    if length(col->>'name') > 60 or length(btrim(col->>'name')) < 1
      or col->>'unit' not in ('cm','in','kg','lb') then return false; end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(guide->'columns')
    group by lower(btrim(value->>'name')), value->>'unit' having count(*) > 1) then return false; end if;
  if jsonb_typeof(guide->'rows') is distinct from 'array' then return false; end if;
  if jsonb_array_length(guide->'rows') not between 1 and 100 then return false; end if;
  if jsonb_typeof(variants) is distinct from 'array' then return false; end if;
  if exists (select 1 from jsonb_array_elements(variants) where jsonb_typeof(value->'label') is distinct from 'string') then return false; end if;
  for size_row in select value from jsonb_array_elements(guide->'rows') loop
    if jsonb_typeof(size_row) is distinct from 'object'
      or (size_row - array['label','values']) <> '{}'::jsonb
      or jsonb_typeof(size_row->'label') is distinct from 'string'
      or jsonb_typeof(size_row->'values') is distinct from 'array' then return false; end if;
    if length(size_row->>'label') > 100 or length(btrim(size_row->>'label')) < 1
      or jsonb_array_length(size_row->'values') <> jsonb_array_length(guide->'columns') then return false; end if;
    if not exists (select 1 from jsonb_array_elements(variants) where btrim(value->>'label') = btrim(size_row->>'label')) then return false; end if;
    for cell in select value from jsonb_array_elements(size_row->'values') loop
      if jsonb_typeof(cell) is distinct from 'string' then return false; end if;
      if length(cell #>> '{}') > 60 or length(btrim(cell #>> '{}')) < 1 then return false; end if;
    end loop;
  end loop;
  if exists (select 1 from jsonb_array_elements(guide->'rows') group by btrim(value->>'label') having count(*) > 1) then return false; end if;
  return jsonb_array_length(guide->'rows') = (select count(distinct btrim(value->>'label')) from jsonb_array_elements(variants));
end;
$function$;

revoke all on function private.valid_marketplace_details(jsonb,jsonb) from public, anon;
grant execute on function private.valid_marketplace_details(jsonb,jsonb) to authenticated;

alter table public.marketplace_listings add column details jsonb not null default '{}'::jsonb;
alter table public.marketplace_listings add constraint marketplace_details_valid
  check (private.valid_marketplace_details(details, variants));

-- Existing RLS and whole-row guards cover this new content automatically:
-- suppliers edit drafts/rejections only; reviewed/published details remain locked.
-- No new write policy, role or SECURITY DEFINER entry point is introduced.
commit;
