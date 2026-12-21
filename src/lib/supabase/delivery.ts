import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  DeliveryCommand,
  DeliveryInput,
  DeliveryRequest,
} from "../delivery";
import { ProductInputError } from "../product-validation";

type Row = {
  id: string;
  buyer_id: string;
  brand_id: string;
  buyer_name: string;
  country: string;
  city: string;
  postal_code: string;
  items: DeliveryRequest["items"];
  items_subtotal_usd: number;
  commission_rate: number;
  shipping_usd: number | null;
  carrier: string;
  eta_min_days: number | null;
  eta_max_days: number | null;
  valid_days: number;
  duties_note: string;
  supplier_note: string;
  expires_at: string | null;
  tracking_carrier: string;
  tracking_number: string;
  status: DeliveryRequest["status"];
  revision: number;
  created_at: string;
  updated_at: string;
  simulation: boolean;
  history: DeliveryRequest["history"];
};
export function deliveryFromRow(row: Row): DeliveryRequest {
  if (!row.simulation)
    throw new Error("Only simulated delivery workflows are supported.");
  return {
    id: row.id,
    buyerId: row.buyer_id,
    brandId: row.brand_id,
    buyerName: row.buyer_name,
    country: row.country,
    city: row.city,
    postalCode: row.postal_code,
    items: row.items,
    itemsSubtotalUsd: Number(row.items_subtotal_usd),
    commissionRate: Number(row.commission_rate),
    shippingUsd: row.shipping_usd === null ? null : Number(row.shipping_usd),
    carrier: row.carrier,
    etaMinDays: row.eta_min_days,
    etaMaxDays: row.eta_max_days,
    validDays: row.valid_days,
    dutiesNote: row.duties_note,
    note: row.supplier_note,
    expiresAt: row.expires_at,
    trackingCarrier: row.tracking_carrier,
    trackingNumber: row.tracking_number,
    status: row.status,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    simulation: true,
    history: row.history,
  };
}
function fail(error: { code?: string; message: string }) {
  if (error.code === "P0001") throw new ProductInputError(error.message);
  if (error.code === "23505")
    throw new ProductInputError(
      "This request may already exist. Check My requests before retrying.",
    );
  throw new Error("Delivery request could not be confirmed.");
}
export async function readDeliveryRequests(client: SupabaseClient) {
  const { data, error } = await client
    .from("marketplace_delivery_requests")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as Row[]).map(deliveryFromRow);
}
export async function insertDeliveryRequest(
  client: SupabaseClient,
  input: DeliveryInput,
) {
  const { data, error } = await client
    .rpc("create_delivery_request", {
      p_id: input.id,
      p_brand_id: input.brandId,
      p_buyer_name: input.buyerName,
      p_country: input.country,
      p_city: input.city,
      p_postal_code: input.postalCode,
      p_items: input.items,
      p_commission_rate: input.commissionRate,
    })
    .single();
  if (error) fail(error);
  return deliveryFromRow(data as Row);
}
export async function updateDeliveryRequest(
  client: SupabaseClient,
  id: string,
  revision: number,
  command: DeliveryCommand,
) {
  const { data, error } = await client
    .rpc("advance_delivery_request", {
      p_id: id,
      p_revision: revision,
      p_action: command.action,
      p_data: command.data ?? {},
    })
    .single();
  if (error) fail(error);
  return deliveryFromRow(data as Row);
}
