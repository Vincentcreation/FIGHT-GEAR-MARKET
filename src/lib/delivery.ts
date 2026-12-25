import type { CartItem, Product } from "./types";
import { ProductInputError } from "./product-validation";
import { roundMoney } from "./money";

export const DEMO_BUYER = { id: "buyer-demo", email: "buyer@example.test" };
export type DeliveryStatus =
  | "requested"
  | "quoted"
  | "accepted"
  | "declined"
  | "cancelled"
  | "shipped"
  | "delivered";
export const DELIVERY_LABELS: Record<DeliveryStatus, string> = {
  requested: "Awaiting supplier",
  quoted: "Quote available",
  accepted: "Demo order confirmed",
  declined: "Supplier declined",
  cancelled: "Cancelled",
  shipped: "Demo shipment recorded",
  delivered: "Marked received",
};
export type DeliveryActor = {
  id: string;
  role?: "supplier" | "admin";
  brandId?: string;
};
export type DeliveryItem = CartItem & {
  productName: string;
  variantLabel: string;
  sku: string;
  unitPriceUsd: number;
  lineTotalUsd: number;
};
export type DeliveryInput = {
  id: string;
  brandId: string;
  buyerName: string;
  country: string;
  city: string;
  postalCode: string;
  items: CartItem[];
  commissionRate: number;
};
export type DeliveryQuote = {
  shippingUsd: number;
  carrier: string;
  etaMinDays: number;
  etaMaxDays: number;
  validDays: number;
  dutiesNote: string;
  note: string;
};
export type DeliveryCommand =
  | { action: "quote"; data: DeliveryQuote }
  | { action: "decline"; data: { note: string } }
  | { action: "accept" | "cancel" | "receive"; data?: Record<string, never> }
  | { action: "ship"; data: { carrier: string; trackingNumber: string } };
export type DeliveryRequest = {
  id: string;
  buyerId: string;
  brandId: string;
  buyerName: string;
  country: string;
  city: string;
  postalCode: string;
  items: DeliveryItem[];
  itemsSubtotalUsd: number;
  commissionRate: number;
  shippingUsd: number | null;
  carrier: string;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  dutiesNote: string;
  note: string;
  validDays: number;
  expiresAt: string | null;
  trackingCarrier: string;
  trackingNumber: string;
  status: DeliveryStatus;
  revision: number;
  createdAt: string;
  updatedAt: string;
  simulation: true;
  history: Array<{
    action: string;
    status: DeliveryStatus;
    at: string;
    actor: "buyer" | "supplier";
  }>;
};

function text(value: string, label: string, min: number, max: number) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.length > max ||
    value.includes("\0")
  )
    throw new ProductInputError(`${label} needs ${min}–${max} characters.`);
  return value.trim();
}
export function validateDeliveryInput(input: DeliveryInput) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input.id,
    )
  )
    throw new ProductInputError("Start a new request and try again.");
  text(input.brandId, "Brand", 1, 200);
  text(input.buyerName, "Buyer name", 1, 100);
  text(input.country, "Country", 2, 100);
  text(input.city, "City", 1, 100);
  text(input.postalCode, "Postal code", 0, 20);
  if (![0.01, 0.02, 0.05].includes(input.commissionRate))
    throw new ProductInputError("Choose a supported demo commission rate.");
  if (
    !Array.isArray(input.items) ||
    input.items.length < 1 ||
    input.items.length > 50
  )
    throw new ProductInputError("Request a quote for 1–50 product variants.");
  const seen = new Set<string>();
  for (const item of input.items) {
    text(item.productId, "Product", 1, 200);
    text(item.variantId, "Variant", 1, 100);
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 99
    )
      throw new ProductInputError(
        "Quote quantities must be whole numbers between 1 and 99 per variant.",
      );
    const key = JSON.stringify([item.productId, item.variantId]);
    if (seen.has(key))
      throw new ProductInputError(
        "Each product variant can appear only once in a request.",
      );
    seen.add(key);
  }
}
export function snapshotDeliveryItems(
  brandId: string,
  items: CartItem[],
  products: Product[],
): DeliveryItem[] {
  return items.map((item) => {
    const product = products.find(
      (product) => product.id === item.productId && product.brandId === brandId,
    );
    const variant = product?.variants.find(
      (variant) => variant.id === item.variantId,
    );
    if (
      !product ||
      !variant ||
      variant.stock < item.quantity ||
      !Number.isFinite(variant.priceUsd) ||
      variant.priceUsd <= 0
    )
      throw new ProductInputError(
        "Some items are unavailable. Refresh the cart and check quantities before requesting a quote.",
      );
    return {
      productId: product.id,
      variantId: variant.id,
      quantity: item.quantity,
      productName: product.name,
      variantLabel: variant.label,
      sku: variant.sku,
      unitPriceUsd: variant.priceUsd,
      lineTotalUsd: roundMoney(variant.priceUsd * item.quantity),
    };
  });
}
export function createDeliveryRequest(
  input: DeliveryInput,
  buyerId: string,
  products: Product[],
  now = new Date(),
): DeliveryRequest {
  validateDeliveryInput(input);
  const items = snapshotDeliveryItems(input.brandId, input.items, products);
  const subtotal =
    items.reduce((sum, item) => sum + Math.round(item.lineTotalUsd * 100), 0) /
    100;
  if (subtotal > 1_000_000)
    throw new ProductInputError(
      "This preview supports requests up to $1,000,000 in items.",
    );
  const at = now.toISOString();
  return {
    id: input.id,
    buyerId,
    brandId: input.brandId,
    buyerName: input.buyerName.trim(),
    country: input.country.trim(),
    city: input.city.trim(),
    postalCode: input.postalCode.trim(),
    items,
    itemsSubtotalUsd: subtotal,
    commissionRate: input.commissionRate,
    shippingUsd: null,
    carrier: "",
    etaMinDays: null,
    etaMaxDays: null,
    dutiesNote: "",
    note: "",
    validDays: 7,
    expiresAt: null,
    trackingCarrier: "",
    trackingNumber: "",
    status: "requested",
    revision: 1,
    createdAt: at,
    updatedAt: at,
    simulation: true,
    history: [{ action: "request", status: "requested", actor: "buyer", at }],
  };
}
export function canReadDelivery(
  request: DeliveryRequest,
  actor: DeliveryActor | null,
) {
  return (
    !!actor &&
    (request.buyerId === actor.id ||
      actor.role === "admin" ||
      (actor.role === "supplier" && actor.brandId === request.brandId))
  );
}
export function quoteExpired(request: DeliveryRequest, now = Date.now()) {
  return (
    request.status === "quoted" &&
    (!request.expiresAt || Date.parse(request.expiresAt) <= now)
  );
}
export function validateDeliveryQuote(quote: DeliveryQuote) {
  if (
    !Number.isFinite(quote.shippingUsd) ||
    quote.shippingUsd < 0 ||
    quote.shippingUsd > 10000 ||
    roundMoney(quote.shippingUsd) !== quote.shippingUsd
  )
    throw new ProductInputError(
      "Shipping must be between $0 and $10,000, with at most two decimals.",
    );
  text(quote.carrier, "Carrier or service", 1, 100);
  text(quote.dutiesNote, "Import charges information", 1, 1000);
  text(quote.note, "Supplier note", 0, 1000);
  if (
    ![quote.etaMinDays, quote.etaMaxDays].every(
      (value) => Number.isInteger(value) && value >= 1 && value <= 120,
    ) ||
    quote.etaMinDays > quote.etaMaxDays
  )
    throw new ProductInputError(
      "Choose a delivery estimate between 1 and 120 business days, with the minimum no greater than the maximum.",
    );
  if (
    !Number.isInteger(quote.validDays) ||
    quote.validDays < 1 ||
    quote.validDays > 30
  )
    throw new ProductInputError("A quote can stay valid for 1–30 days.");
}
export function advanceDelivery(
  request: DeliveryRequest,
  actor: DeliveryActor,
  expectedRevision: number,
  command: DeliveryCommand,
  products: Product[],
  now = new Date(),
): DeliveryRequest {
  if (!canReadDelivery(request, actor))
    throw new ProductInputError("Request unavailable.");
  if (request.revision !== expectedRevision)
    throw new ProductInputError(
      "This request has changed. Refresh it before continuing.",
    );
  if (request.history.length >= 100)
    throw new ProductInputError(
      "This request has reached its update limit. Create a new request.",
    );
  const buyer = request.buyerId === actor.id;
  const supplier =
    actor.role === "supplier" && request.brandId === actor.brandId;
  const next = structuredClone(request);
  let who: "buyer" | "supplier" = "buyer";
  if (command.action === "quote") {
    if (!supplier || !["requested", "quoted"].includes(request.status))
      throw new ProductInputError(
        "Only this brand's supplier can quote an open request.",
      );
    validateDeliveryQuote(command.data);
    next.shippingUsd = command.data.shippingUsd;
    next.carrier = command.data.carrier.trim();
    next.etaMinDays = command.data.etaMinDays;
    next.etaMaxDays = command.data.etaMaxDays;
    next.validDays = command.data.validDays;
    next.dutiesNote = command.data.dutiesNote.trim();
    next.note = command.data.note.trim();
    next.expiresAt = new Date(
      now.getTime() + command.data.validDays * 86400000,
    ).toISOString();
    next.status = "quoted";
    who = "supplier";
  } else if (command.action === "decline") {
    if (!supplier || !["requested", "quoted"].includes(request.status))
      throw new ProductInputError(
        "Only the supplier can decline an open request.",
      );
    next.note = text(command.data.note, "Decline reason", 1, 1000);
    next.status = "declined";
    who = "supplier";
  } else if (command.action === "accept") {
    if (!buyer || request.status !== "quoted")
      throw new ProductInputError(
        "Only the buyer can accept an available quote.",
      );
    if (quoteExpired(request, now.getTime()))
      throw new ProductInputError(
        "This quote has expired. Ask the supplier for a fresh quote.",
      );
    snapshotDeliveryItems(request.brandId, request.items, products);
    next.status = "accepted";
  } else if (command.action === "cancel") {
    if (!buyer || !["requested", "quoted"].includes(request.status))
      throw new ProductInputError("Only the buyer can cancel an open request.");
    next.status = "cancelled";
  } else if (command.action === "ship") {
    if (!supplier || request.status !== "accepted")
      throw new ProductInputError(
        "Only the supplier can record shipment after demo acceptance.",
      );
    next.trackingCarrier = text(
      command.data.carrier,
      "Tracking carrier",
      1,
      100,
    );
    next.trackingNumber = text(
      command.data.trackingNumber,
      "Tracking reference",
      1,
      100,
    );
    next.status = "shipped";
    who = "supplier";
  } else if (command.action === "receive") {
    if (!buyer || request.status !== "shipped")
      throw new ProductInputError(
        "Only the buyer can mark a shipped demo order received.",
      );
    next.status = "delivered";
  } else throw new ProductInputError("Unsupported request action.");
  next.revision += 1;
  next.updatedAt = now.toISOString();
  next.history.push({
    action: command.action,
    status: next.status,
    actor: who,
    at: next.updatedAt,
  });
  return next;
}
export function deliveryReference(id: string) {
  return "FGM-" + id.slice(0, 8).toUpperCase();
}
