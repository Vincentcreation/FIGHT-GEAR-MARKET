import type { CartItem, SimulatedOrder } from "./types";

export const BROWSER_STORAGE_WARNING =
  "Browser storage is full or blocked. Changes in this tab may be lost when you leave. Allow storage or free up space, then reload before continuing.";

type Restored<T> = { value: T; recovered: boolean };
type RecordValue = Record<string, unknown>;
const record = (value: unknown): value is RecordValue =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const quantity = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value > 0 &&
  value <= 1_000_000;
const money = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

function readArray<T>(
  raw: string | null,
  valid: (entry: unknown) => entry is T,
): Restored<T[]> {
  if (raw === null) return { value: [], recovered: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { value: [], recovered: true };
    const value = parsed.filter(valid);
    return { value, recovered: value.length !== parsed.length };
  } catch {
    return { value: [], recovered: true };
  }
}

export function restoreCart(raw: string | null): Restored<CartItem[]> {
  const result = readArray(
    raw,
    (entry): entry is CartItem =>
      record(entry) &&
      text(entry.productId) &&
      text(entry.variantId) &&
      quantity(entry.quantity),
  );
  const lines = new Map<string, CartItem>();
  for (const item of result.value) {
    const key = JSON.stringify([item.productId, item.variantId]);
    const previous = lines.get(key);
    if (previous) {
      result.recovered = true;
      const total = previous.quantity + item.quantity;
      if (quantity(total)) lines.set(key, { ...previous, quantity: total });
    } else {
      // Copy only cart fields; saved browser data is not a trusted product.
      lines.set(key, {
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
      });
    }
  }
  return { value: [...lines.values()], recovered: result.recovered };
}

function isOrder(value: unknown): value is SimulatedOrder {
  if (!record(value)) return false;
  return (
    ["id", "createdAt", "brandId", "brandName", "buyerName", "destination"].every(
      (field) => text(value[field]),
    ) &&
    Number.isFinite(Date.parse(value.createdAt as string)) &&
    value.status === "simulated" &&
    [
      "itemsSubtotalUsd", "shippingUsd", "commissionUsd", "sellerPayoutUsd",
    ].every((field) => money(value[field])) &&
    money(value.commissionRate) && value.commissionRate <= 1 &&
    Array.isArray(value.items) && value.items.length > 0 &&
    value.items.every(
      (item: unknown) =>
        record(item) &&
        ["productId", "productName", "variantId", "variantLabel"].every(
          (field) => text(item[field]),
        ) &&
        quantity(item.quantity) && money(item.unitPriceUsd) && money(item.lineTotalUsd),
    )
  );
}

export function restoreOrders(raw: string | null): Restored<SimulatedOrder[]> {
  const result = readArray(raw, isOrder);
  const ids = new Set<string>();
  const value = result.value.filter((order) => {
    if (ids.has(order.id)) {
      result.recovered = true;
      return false;
    }
    ids.add(order.id);
    return true;
  });
  return { value, recovered: result.recovered };
}

// Accessing localStorage itself can throw, including during session removal.
export function writeBrowserJson(key: string, value: unknown): boolean {
  try {
    if (value === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
