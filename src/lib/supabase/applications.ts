import type { SupabaseClient } from "@supabase/supabase-js";
import {
  normalizeApplication,
  type SupplierApplication,
  type SupplierApplicationInput,
} from "@/lib/supplier-applications";

export type ApplicationRow = {
  id: string;
  user_id: string;
  brand_name: string;
  tagline: string;
  origin: string;
  description: string;
  website: string;
  accent: string;
  contact_name: string;
  contact_email: string;
  authorized: boolean;
  status: SupplierApplication["status"];
  revision: number;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  review_note: string;
  brand_id: string | null;
};
export function toApplication(row: ApplicationRow): SupplierApplication {
  return {
    id: row.id,
    userId: row.user_id,
    brandName: row.brand_name,
    tagline: row.tagline,
    origin: row.origin,
    description: row.description,
    website: row.website,
    accent: row.accent,
    contactName: row.contact_name,
    contactEmail: row.contact_email,
    authorized: row.authorized,
    status: row.status,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reviewedAt: row.reviewed_at ?? undefined,
    reviewNote: row.review_note,
    brandId: row.brand_id ?? undefined,
  };
}
export async function submitSupplierApplication(
  client: SupabaseClient,
  userId: string,
  input: SupplierApplicationInput,
  current?: SupplierApplication,
  expectedRevision?: number,
) {
  const value = normalizeApplication(input);
  const fields = {
    brand_name: value.brandName,
    tagline: value.tagline,
    origin: value.origin,
    description: value.description,
    website: value.website,
    accent: value.accent,
    contact_name: value.contactName,
    contact_email: value.contactEmail,
    authorized: value.authorized,
    status: "pending",
  };
  const query = current
    ? client
        .from("marketplace_supplier_applications")
        .update(fields)
        .eq("id", current.id)
        .eq("revision", expectedRevision)
    : client
        .from("marketplace_supplier_applications")
        .insert({ ...fields, id: crypto.randomUUID(), user_id: userId });
  const { data, error } = await query.select().maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Application changed; refresh before submitting.");
  return toApplication(data);
}
export async function decideSupplierApplication(
  client: SupabaseClient,
  id: string,
  revision: number,
  decision: "approved" | "rejected",
  note: string,
) {
  const { data, error } = await client
    .rpc("review_supplier_application", {
      p_application_id: id,
      p_expected_revision: revision,
      p_decision: decision,
      p_review_note: note.trim(),
    })
    .single();
  if (error) throw error;
  return toApplication(data as ApplicationRow);
}
