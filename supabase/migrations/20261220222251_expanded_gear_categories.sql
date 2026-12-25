begin;
alter table public.marketplace_listings drop constraint marketplace_listings_category_check;
alter table public.marketplace_listings drop constraint marketplace_listings_check;
alter table public.marketplace_listings add constraint marketplace_listings_category_check
  check (category in ('gloves', 'shorts', 'hand-wraps', 'shin-guards', 'gis', 'rashguards'));
alter table public.marketplace_listings add constraint marketplace_listings_variant_category_check check (
  (category = 'gloves' and variant_kind = 'weight')
  or (category = 'hand-wraps' and variant_kind = 'length')
  or (category in ('shorts', 'shin-guards', 'gis', 'rashguards') and variant_kind = 'size')
);
commit;
