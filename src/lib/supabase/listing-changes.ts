import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ListingChange,
  ListingChangeAction,
  ListingContent,
} from "../listing-changes";

export type ListingChangeRow = {
  id: string;
  listing_id: string;
  brand_id: string;
  created_by: string;
  base_content_version: number;
  base_content: ListingContent;
  proposed_content: ListingContent;
  status: ListingChange["status"];
  revision: number;
  review_note: string;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
};
export const toListingChange = (row: ListingChangeRow): ListingChange => ({
  id: row.id,
  listingId: row.listing_id,
  brandId: row.brand_id,
  createdBy: row.created_by,
  baseContentVersion: row.base_content_version,
  baseContent: row.base_content,
  proposedContent: row.proposed_content,
  status: row.status,
  revision: row.revision,
  reviewNote: row.review_note,
  reviewedBy: row.reviewed_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  submittedAt: row.submitted_at,
  reviewedAt: row.reviewed_at,
});
export async function createContentUpdate(
  client: SupabaseClient,
  listingId: string,
  id: string,
) {
  const { data, error } = await client
    .rpc("create_listing_change", { p_id: id, p_listing_id: listingId })
    .single();
  if (error) throw error;
  return toListingChange(data as ListingChangeRow);
}
export async function advanceContentUpdate(
  client: SupabaseClient,
  id: string,
  revision: number,
  action: ListingChangeAction,
  input: { content?: ListingContent; note?: string } = {},
) {
  const { data, error } = await client
    .rpc("advance_listing_change", {
      p_id: id,
      p_revision: revision,
      p_action: action,
      p_data: input,
    })
    .single();
  if (error) throw error;
  return toListingChange(data as ListingChangeRow);
}
