import type { SupabaseClient } from "@supabase/supabase-js";
import type { SupportCase, SupportCommand, SupportInput } from "../support";
import { ProductInputError } from "../product-validation";

type Row = {
  id: string;
  delivery_id: string;
  buyer_id: string;
  brand_id: string;
  kind: SupportCase["kind"];
  reason: SupportCase["reason"];
  description: string;
  items: SupportCase["items"];
  status: SupportCase["status"];
  escalated: boolean;
  return_instructions: string;
  return_shipping: SupportCase["returnShipping"];
  return_carrier: string;
  return_tracking: string;
  resolution: SupportCase["resolution"];
  history: SupportCase["history"];
  revision: number;
  created_at: string;
  updated_at: string;
  simulation: boolean;
};
function fromRow(row: Row): SupportCase {
  if (row.simulation !== true)
    throw new Error("Only simulated support cases are supported.");
  return {
    id: row.id,
    deliveryId: row.delivery_id,
    buyerId: row.buyer_id,
    brandId: row.brand_id,
    kind: row.kind,
    reason: row.reason,
    description: row.description,
    items: row.items,
    status: row.status,
    escalated: row.escalated,
    returnInstructions: row.return_instructions,
    returnShipping: row.return_shipping,
    returnCarrier: row.return_carrier,
    returnTracking: row.return_tracking,
    resolution: row.resolution,
    history: row.history,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    simulation: true,
  };
}
function fail(error: { code?: string; message: string }): never {
  if (error.code === "P0001") throw new ProductInputError(error.message);
  if (error.code === "23505")
    throw new ProductInputError(
      "A case may already exist. Refresh My support cases before trying again.",
    );
  throw new Error("Support change could not be confirmed.");
}
export async function readSupportCases(client: SupabaseClient) {
  const { data, error } = await client
    .from("marketplace_support_cases")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data as Row[]).map(fromRow);
}
export async function insertSupportCase(
  client: SupabaseClient,
  input: SupportInput,
) {
  const { data, error } = await client
    .rpc("create_support_case", {
      p_id: input.id,
      p_delivery_id: input.deliveryId,
      p_kind: input.kind,
      p_reason: input.reason,
      p_description: input.description,
      p_items: input.items,
    })
    .single();
  if (error) fail(error);
  return fromRow(data as Row);
}
export async function updateSupportCase(
  client: SupabaseClient,
  id: string,
  revision: number,
  command: SupportCommand,
) {
  const { data, error } = await client
    .rpc("advance_support_case", {
      p_id: id,
      p_revision: revision,
      p_action: command.action,
      p_data: command.data ?? {},
    })
    .single();
  if (error) fail(error);
  return fromRow(data as Row);
}
