import type { CartItem } from "./types";
import { ProductInputError } from "./product-validation";
import type { DeliveryActor, DeliveryItem, DeliveryRequest } from "./delivery";
import { roundMoney } from "./money";

export const SUPPORT_REASONS = {
  delivery: "Delivery question",
  damaged: "Damaged gear",
  wrong_item: "Wrong item",
  size_fit: "Size or fit",
  changed_mind: "Changed my mind",
  other: "Something else",
};
export const SUPPORT_STATUSES = {
  open: "New case",
  under_review: "Under review",
  waiting_on_buyer: "Waiting for buyer",
  return_authorized: "Demo return authorized",
  return_in_transit: "Demo return recorded",
  resolved: "Resolved",
  withdrawn: "Withdrawn",
};
export const SUPPORT_RESOLUTIONS = {
  information: "Information provided",
  replacement_demo: "Demo replacement agreed",
  refund_demo: "Demo refund agreed",
  declined: "Request declined",
};
export type SupportKind = "issue" | "return";
export type SupportStatus = keyof typeof SUPPORT_STATUSES;
export type SupportReason = keyof typeof SUPPORT_REASONS;
export type SupportResolution = keyof typeof SUPPORT_RESOLUTIONS;
export type SupportEntry = {
  action: string;
  author: "buyer" | "supplier" | "admin";
  body: string;
  at: string;
};
export type SupportCase = {
  id: string;
  deliveryId: string;
  buyerId: string;
  brandId: string;
  kind: SupportKind;
  reason: SupportReason;
  description: string;
  items: DeliveryItem[];
  status: SupportStatus;
  escalated: boolean;
  returnInstructions: string;
  returnShipping: "buyer" | "supplier" | null;
  returnCarrier: string;
  returnTracking: string;
  resolution: SupportResolution | null;
  history: SupportEntry[];
  revision: number;
  createdAt: string;
  updatedAt: string;
  simulation: true;
};
export type SupportInput = {
  id: string;
  deliveryId: string;
  kind: SupportKind;
  reason: SupportReason;
  description: string;
  items: CartItem[];
};
export type SupportCommand =
  | { action: "reply" | "request_info" | "escalate"; data: { message: string } }
  | {
      action: "authorize_return";
      data: { message: string; shipping: "buyer" | "supplier" };
    }
  | {
      action: "record_return";
      data: { carrier: string; trackingNumber: string };
    }
  | {
      action: "resolve";
      data: { message: string; resolution: SupportResolution };
    }
  | { action: "withdraw"; data?: Record<string, never> };

function text(value: unknown, label: string, min = 1, max = 2000): string {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.length > max ||
    value.includes("\0")
  )
    throw new ProductInputError(`${label} needs ${min}–${max} characters.`);
  return value.trim();
}
function uuid(value: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new ProductInputError(
      "Open a demo order and start a new support case.",
    );
}
export function supportIsActive(support: Pick<SupportCase, "status">) {
  return !["resolved", "withdrawn"].includes(support.status);
}
export function canReadSupport(
  support: SupportCase,
  actor: DeliveryActor | null,
) {
  return (
    !!actor &&
    (support.buyerId === actor.id ||
      actor.role === "admin" ||
      (actor.role === "supplier" && actor.brandId === support.brandId))
  );
}
export function validateSupportInput(input: SupportInput) {
  uuid(input.id);
  uuid(input.deliveryId);
  if (
    !["issue", "return"].includes(input.kind) ||
    !Object.hasOwn(SUPPORT_REASONS, input.reason)
  )
    throw new ProductInputError("Choose a supported case type and reason.");
  text(input.description, "Describe the issue", 10);
  if (
    !Array.isArray(input.items) ||
    input.items.length > 50 ||
    (input.kind === "return" && input.items.length === 0)
  )
    throw new ProductInputError(
      "Select the gear and quantities for this return.",
    );
  if (input.kind === "issue" && input.items.length !== 0)
    throw new ProductInputError("Order issues use the original order items.");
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
        "Return quantities must be whole numbers from 1 to 99.",
      );
    const key = JSON.stringify([item.productId, item.variantId]);
    if (seen.has(key))
      throw new ProductInputError("Select each variant only once.");
    seen.add(key);
  }
}
export function createSupportCase(
  input: SupportInput,
  actor: DeliveryActor,
  delivery: DeliveryRequest,
  existing: SupportCase[],
  now = new Date(),
): SupportCase {
  validateSupportInput(input);
  if (
    delivery.id !== input.deliveryId ||
    delivery.buyerId !== actor.id ||
    !delivery.simulation
  )
    throw new ProductInputError(
      "Only the buyer can open a case for this demo order.",
    );
  if (!["accepted", "shipped", "delivered"].includes(delivery.status))
    throw new ProductInputError(
      "Support opens after a demo order is confirmed.",
    );
  if (input.kind === "return" && delivery.status !== "delivered")
    throw new ProductInputError(
      "Mark the demo order received before requesting a return.",
    );
  if (
    existing.some(
      (entry) =>
        entry.id === input.id ||
        (entry.deliveryId === delivery.id && supportIsActive(entry)),
    )
  )
    throw new ProductInputError(
      "A case may already exist. Check My support cases before trying again.",
    );
  const items =
    input.kind === "issue"
      ? structuredClone(delivery.items)
      : input.items.map((item) => {
          const original = delivery.items.find(
            (line) =>
              line.productId === item.productId &&
              line.variantId === item.variantId,
          );
          if (!original || item.quantity > original.quantity)
            throw new ProductInputError(
              "Return quantities cannot exceed the original order.",
            );
          return {
            ...original,
            quantity: item.quantity,
            lineTotalUsd: roundMoney(original.unitPriceUsd * item.quantity),
          };
        });
  const at = now.toISOString();
  const description = input.description.trim();
  return {
    id: input.id,
    deliveryId: delivery.id,
    buyerId: delivery.buyerId,
    brandId: delivery.brandId,
    kind: input.kind,
    reason: input.reason,
    description,
    items,
    status: "open",
    escalated: false,
    returnInstructions: "",
    returnShipping: null,
    returnCarrier: "",
    returnTracking: "",
    resolution: null,
    history: [{ action: "open", author: "buyer", body: description, at }],
    revision: 1,
    createdAt: at,
    updatedAt: at,
    simulation: true,
  };
}
export function advanceSupport(
  support: SupportCase,
  actor: DeliveryActor,
  revision: number,
  command: SupportCommand,
  now = new Date(),
): SupportCase {
  if (!canReadSupport(support, actor))
    throw new ProductInputError("Support case unavailable.");
  if (revision !== support.revision)
    throw new ProductInputError(
      "This case changed. Refresh before trying again.",
    );
  if (!supportIsActive(support))
    throw new ProductInputError(
      "This case is closed. Open a new case from the order if you still need help.",
    );
  if (
    support.history.length >= 100 ||
    (support.history.length >= 99 &&
      !["resolve", "withdraw"].includes(command.action))
  )
    throw new ProductInputError(
      "This case has reached its reply limit. The supplier or FGM team can resolve it.",
    );
  const buyer = support.buyerId === actor.id;
  const staff =
    actor.role === "admin" ||
    (actor.role === "supplier" && actor.brandId === support.brandId);
  const review = ["open", "under_review", "waiting_on_buyer"].includes(
    support.status,
  );
  const next = structuredClone(support);
  let author: SupportEntry["author"] =
    actor.role === "admin" ? "admin" : staff ? "supplier" : "buyer";
  let body = "";
  if (command.action === "reply") {
    body = text(command.data.message, "Reply");
    if (
      (buyer && support.status === "waiting_on_buyer") ||
      (staff && support.status === "open")
    )
      next.status = "under_review";
  } else if (command.action === "request_info") {
    if (!staff || !review)
      throw new ProductInputError(
        "Only the supplier or FGM team can request details during review.",
      );
    body = text(command.data.message, "Information request", 10);
    next.status = "waiting_on_buyer";
  } else if (command.action === "authorize_return") {
    if (!staff || !review || support.kind !== "return")
      throw new ProductInputError(
        "Only return cases under review can be authorized by the supplier or FGM team.",
      );
    body = text(command.data.message, "Demo return instructions", 10);
    if (!["buyer", "supplier"].includes(command.data.shipping))
      throw new ProductInputError("Specify who pays demo return shipping.");
    next.returnInstructions = body;
    next.returnShipping = command.data.shipping;
    next.status = "return_authorized";
  } else if (command.action === "record_return") {
    if (!buyer || support.status !== "return_authorized")
      throw new ProductInputError(
        "Only the buyer can record an authorized demo return.",
      );
    next.returnCarrier = text(command.data.carrier, "Return carrier", 1, 100);
    next.returnTracking = text(
      command.data.trackingNumber,
      "Return tracking reference",
      1,
      100,
    );
    next.status = "return_in_transit";
    body = "Buyer recorded a fictional return tracking reference.";
    author = "buyer";
  } else if (command.action === "resolve") {
    if (!staff)
      throw new ProductInputError(
        "Only the supplier or FGM team can resolve this case.",
      );
    if (!Object.hasOwn(SUPPORT_RESOLUTIONS, command.data.resolution))
      throw new ProductInputError("Choose a supported demo outcome.");
    body = text(command.data.message, "Resolution explanation", 10);
    next.resolution = command.data.resolution;
    next.status = "resolved";
  } else if (command.action === "withdraw") {
    if (!buyer || support.status === "return_in_transit")
      throw new ProductInputError(
        "Only the buyer can withdraw before return tracking is recorded.",
      );
    next.status = "withdrawn";
    body = "Buyer withdrew this demo case.";
    author = "buyer";
  } else if (command.action === "escalate") {
    if (!buyer || support.escalated)
      throw new ProductInputError(
        "Only the buyer can request one FGM review for an active case.",
      );
    body = text(command.data.message, "FGM review request", 10);
    next.escalated = true;
    author = "buyer";
  } else throw new ProductInputError("Unsupported support action.");
  next.revision++;
  next.updatedAt = now.toISOString();
  next.history.push({
    action: command.action,
    author,
    body,
    at: next.updatedAt,
  });
  return next;
}
export function supportReference(id: string) {
  return "FGM-S-" + id.slice(0, 8).toUpperCase();
}
