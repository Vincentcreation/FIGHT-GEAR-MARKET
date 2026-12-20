import type { SupabaseClient } from "@supabase/supabase-js";
import {
  defaultVariantKind,
  defaultVariants,
  listingToProduct,
  slugify,
  type PortalAccount,
  type PortalListing,
} from "@/lib/portal";
import type { DraftInput, DraftPatch } from "@/context/portal-context";
import type { Product } from "@/lib/types";

type ListingRow = {
  id: string;
  slug: string;
  brand_id: string;
  name: string;
  summary: string;
  description: string;
  category: Product["category"];
  color: string;
  variant_kind: Product["variantKind"];
  variants: Product["variants"];
  status: PortalListing["status"];
  revision: number;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
};

export type PortalSnapshot = {
  account: PortalAccount | null;
  listings: PortalListing[];
  products: Product[];
};

function toListing(row: ListingRow, note?: string): PortalListing {
  return {
    id: row.id,
    slug: row.slug,
    brandId: row.brand_id,
    name: row.name,
    summary: row.summary,
    description: row.description,
    category: row.category,
    color: row.color,
    variantKind: row.variant_kind,
    variants: row.variants,
    status: row.status,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at ?? undefined,
    reviewedAt: row.reviewed_at ?? undefined,
    reviewNote: row.status === "rejected" ? note : undefined,
    source: "supplier",
  };
}

export async function readPortal(
  client: SupabaseClient,
  userId: string | null,
): Promise<PortalSnapshot> {
  let account: PortalAccount | null = null;
  if (userId) {
    const { data, error } = await client
      .from("marketplace_accounts")
      .select("user_id, role, name, brand_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (data)
      account = {
        id: data.user_id,
        role: data.role,
        name: data.name,
        brandId: data.brand_id ?? undefined,
      };
  }

  const { data: rows, error } = await client
    .from("marketplace_listings")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;

  const notes = new Map<string, string>();
  if (account) {
    const result = await client
      .from("marketplace_review_notes")
      .select("listing_id, note");
    if (result.error) throw result.error;
    for (const row of result.data ?? []) notes.set(row.listing_id, row.note);
  }
  const listings = (rows as ListingRow[]).map((row) =>
    toListing(row, notes.get(row.id)),
  );
  return {
    account,
    listings: listings.filter(
      (listing) =>
        account?.role === "admin" || listing.brandId === account?.brandId,
    ),
    products: listings
      .filter((listing) => listing.status === "published")
      .map(listingToProduct),
  };
}

export async function insertDraft(
  client: SupabaseClient,
  brandId: string,
  input: DraftInput,
): Promise<PortalListing> {
  const id = crypto.randomUUID();
  const variantKind = defaultVariantKind(input.category);
  const { data, error } = await client
    .from("marketplace_listings")
    .insert({
      id,
      slug: `${slugify(input.name) || "product"}-${id}`,
      brand_id: brandId,
      name: input.name.trim(),
      summary: input.summary.trim(),
      description: input.description.trim(),
      category: input.category,
      color: input.color,
      variant_kind: variantKind,
      variants: defaultVariants(variantKind),
    })
    .select()
    .single();
  if (error) throw error;
  return toListing(data);
}

export async function saveDraft(
  client: SupabaseClient,
  current: PortalListing,
  patch: DraftPatch,
): Promise<PortalListing> {
  const category = patch.category ?? current.category;
  const variantKind = patch.variantKind ?? defaultVariantKind(category);
  const { data, error } = await client
    .from("marketplace_listings")
    .update({
      name: (patch.name ?? current.name).trim(),
      summary: (patch.summary ?? current.summary).trim(),
      description: (patch.description ?? current.description).trim(),
      category,
      color: patch.color ?? current.color,
      variant_kind: variantKind,
      variants:
        patch.variants ??
        (category !== current.category
          ? defaultVariants(variantKind)
          : current.variants),
    })
    .eq("id", current.id)
    .eq("revision", current.revision)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data)
    throw new Error(
      "This listing has changed. Refresh it before saving again.",
    );
  return toListing(data, current.reviewNote);
}

export async function submitDraft(
  client: SupabaseClient,
  current: PortalListing,
): Promise<PortalListing> {
  const { data, error } = await client
    .from("marketplace_listings")
    .update({ status: "pending_review" })
    .eq("id", current.id)
    .eq("revision", current.revision)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data)
    throw new Error(
      "This listing has changed. Refresh it before submitting again.",
    );
  return toListing(data);
}

export async function reviewDraft(
  client: SupabaseClient,
  current: PortalListing,
  decision: "published" | "rejected",
  note: string,
): Promise<PortalListing> {
  const { data, error } = await client
    .rpc("review_marketplace_listing", {
      p_listing_id: current.id,
      p_expected_revision: current.revision,
      p_decision: decision,
      p_review_note: note.trim(),
    })
    .single();
  if (error) throw error;
  return toListing(data as ListingRow, note);
}
