import type { SupabaseClient } from "@supabase/supabase-js";
import {
  defaultVariantKind,
  defaultVariantsForCategory,
  listingToProduct,
  slugify,
  type PortalAccount,
  type PortalListing,
} from "@/lib/portal";
import type { DraftInput, DraftPatch } from "@/context/portal-context";
import type { Brand, Product } from "@/lib/types";
import { toApplication, type ApplicationRow } from "./applications";
import type { SupplierApplication } from "@/lib/supplier-applications";
import { normalizeProductDetails } from "@/lib/product-details";
import { toListingChange, type ListingChangeRow } from "./listing-changes";
import type { ListingChange } from "../listing-changes";
import { isListingLive } from "../listing-visibility";
import {
  PHOTO_BUCKET,
  MAX_PHOTOS,
  prepareProductPhoto,
} from "@/lib/product-images";
import {
  ProductInputError,
  validateImages,
  validateStockChange,
  validateVariants,
} from "@/lib/product-validation";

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
  images?: Product["images"];
  details?: Product["details"];
  status: PortalListing["status"];
  revision: number;
  content_version?: number;
  paused?: boolean;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
};

export type PortalSnapshot = {
  account: PortalAccount | null;
  listings: PortalListing[];
  products: Product[];
  brands: Brand[];
  applications: SupplierApplication[];
  listingChanges: ListingChange[];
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
    images: row.images ?? [],
    details: normalizeProductDetails(row.details, row.variants),
    status: row.status,
    revision: row.revision,
    contentVersion: row.content_version ?? 1,
    paused: row.paused ?? false,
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
  const brands = await client
    .from("marketplace_brands")
    .select("id, name, slug, tagline, origin, description, website, accent")
    .order("name");
  if (brands.error) throw brands.error;
  let applications: SupplierApplication[] = [];
  if (userId) {
    const result = await client
      .from("marketplace_supplier_applications")
      .select("*")
      .order("created_at", { ascending: false });
    if (result.error) throw result.error;
    applications = (result.data as ApplicationRow[]).map(toApplication);
  }
  let listingChanges: ListingChange[] = [];
  if (account) {
    const result = await client
      .from("marketplace_listing_changes")
      .select("*")
      .order("updated_at", { ascending: false });
    if (result.error) throw result.error;
    listingChanges = (result.data as ListingChangeRow[]).map(toListingChange);
  }
  return {
    account,
    brands: brands.data as Brand[],
    applications,
    listingChanges,
    listings: listings.filter(
      (listing) =>
        account?.role === "admin" || listing.brandId === account?.brandId,
    ),
    products: listings.filter(isListingLive).map(listingToProduct),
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
      variants: defaultVariantsForCategory(input.category),
    })
    .select()
    .single();
  if (error) throw error;
  return toListing(data);
}

export async function insertImportedDrafts(
  client: SupabaseClient,
  drafts: PortalListing[],
): Promise<PortalListing[]> {
  const { data, error } = await client
    .from("marketplace_listings")
    .insert(
      drafts.map((draft) => ({
        id: draft.id,
        slug: draft.slug,
        brand_id: draft.brandId,
        name: draft.name,
        summary: draft.summary,
        description: draft.description,
        category: draft.category,
        color: draft.color,
        variant_kind: draft.variantKind,
        variants: draft.variants,
        images: [],
        status: "draft",
      })),
    )
    .select();
  if (error?.code === "23505")
    throw new ProductInputError(
      "One or more product keys were already imported. No new drafts were saved. Review your workspace before trying again.",
    );
  if (error) throw error;
  if (data?.length !== drafts.length)
    throw new Error("Import result could not be confirmed.");
  return (data as ListingRow[]).map((row) => toListing(row));
}

export async function saveDraft(
  client: SupabaseClient,
  current: PortalListing,
  patch: DraftPatch,
): Promise<PortalListing> {
  const category = patch.category ?? current.category;
  const variantKind = patch.variantKind ?? defaultVariantKind(category);
  const variants =
    patch.variants ??
    (category !== current.category
      ? defaultVariantsForCategory(category)
      : current.variants);
  const images = patch.images ?? current.images ?? [];
  validateVariants(variants);
  validateImages(current.id, current.brandId, images);
  const details = normalizeProductDetails(
    patch.details ?? current.details,
    variants,
  );
  const { data, error } = await client
    .from("marketplace_listings")
    .update({
      name: (patch.name ?? current.name).trim(),
      summary: (patch.summary ?? current.summary).trim(),
      description: (patch.description ?? current.description).trim(),
      category,
      color: patch.color ?? current.color,
      variant_kind: variantKind,
      variants,
      images,
      details,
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

export async function addListingPhoto(
  client: SupabaseClient,
  current: PortalListing,
  file: File,
) {
  if ((current.images?.length ?? 0) >= MAX_PHOTOS)
    throw new ProductInputError("A listing can have up to six photos.");
  const blob = await prepareProductPhoto(file);
  const path = `${current.brandId}/${current.id}/${crypto.randomUUID()}.webp`;
  const bucket = client.storage.from(PHOTO_BUCKET);
  const upload = await bucket.upload(path, blob, {
    contentType: "image/webp",
    upsert: false,
  });
  if (upload.error) throw upload.error;
  try {
    return await saveDraft(client, current, {
      images: [...(current.images ?? []), { path, alt: current.name }],
    });
  } catch (error) {
    // A failed/stale attachment leaves no reference; deletion is allowed by storage RLS.
    await bucket.remove([path]).catch(() => {});
    throw error;
  }
}

export async function removeListingPhoto(
  client: SupabaseClient,
  current: PortalListing,
  path: string,
) {
  if (!current.images?.some((image) => image.path === path))
    throw new ProductInputError(
      "This photo is no longer attached to the listing.",
    );
  const updated = await saveDraft(client, current, {
    images: current.images.filter((image) => image.path !== path),
  });
  // Detach first. A cleanup failure leaves an unlisted, private object, never a broken reference.
  await client.storage
    .from(PHOTO_BUCKET)
    .remove([path])
    .catch(() => {});
  return updated;
}

export async function saveStock(
  client: SupabaseClient,
  current: PortalListing,
  variants: Product["variants"],
) {
  if (current.status !== "published")
    throw new ProductInputError("Stock updates require a published listing.");
  validateStockChange(current.variants, variants);
  const { data, error } = await client
    .from("marketplace_listings")
    .update({ variants })
    .eq("id", current.id)
    .eq("revision", current.revision)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Listing changed; refresh before saving stock.");
  return toListing(data, current.reviewNote);
}

export async function setListingVisibility(
  client: SupabaseClient,
  current: PortalListing,
  revision: number,
  paused: boolean,
) {
  if (
    current.status !== "published" ||
    (current.revision ?? 1) !== revision ||
    typeof paused !== "boolean" ||
    (current.paused ?? false) === paused
  )
    throw new ProductInputError(
      "Refresh the product before changing its shop visibility.",
    );
  const { data, error } = await client
    .rpc("set_listing_visibility", {
      p_listing_id: current.id,
      p_expected_revision: revision,
      p_paused: paused,
    })
    .single();
  if (error) throw error;
  return toListing(data as ListingRow, current.reviewNote);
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
