import type { PortalAccount, PortalListing } from "./portal";
import type { ProductDetails } from "./types";
import { normalizeProductDetails } from "./product-details";
import { ProductInputError } from "./product-validation";

export type ListingContent = {
  name: string;
  summary: string;
  description: string;
  details: ProductDetails;
};
export type ListingChangeStatus =
  "draft" | "pending_review" | "rejected" | "applied" | "withdrawn";
export type ListingChangeAction =
  "save" | "submit" | "withdraw" | "approve" | "reject";
export type ListingChange = {
  id: string;
  listingId: string;
  brandId: string;
  createdBy: string;
  baseContentVersion: number;
  baseContent: ListingContent;
  proposedContent: ListingContent;
  status: ListingChangeStatus;
  revision: number;
  reviewNote: string;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
};
export const CHANGE_STATUS_LABELS: Record<ListingChangeStatus, string> = {
  draft: "Draft",
  pending_review: "In review",
  rejected: "Changes requested",
  applied: "Applied",
  withdrawn: "Withdrawn",
};
export const activeListingChange = (change: ListingChange) =>
  ["draft", "pending_review", "rejected"].includes(change.status);
export function normalizeListingContent(
  input: unknown,
  listing: PortalListing,
): ListingContent {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).some(
      (key) => !["name", "summary", "description", "details"].includes(key),
    )
  )
    throw new ProductInputError(
      "A content update can contain only the product name, summary, description and product details.",
    );
  const value = input as Record<string, unknown>;
  const text = (key: string, limit: number, required = false) => {
    const field = value[key];
    if (
      typeof field !== "string" ||
      field.length > limit ||
      (required && !field.trim())
    )
      throw new ProductInputError(
        `${key}: ${required ? "enter text with" : "use"} at most ${limit} characters.`,
      );
    return field.trim();
  };
  return {
    name: text("name", 200, true),
    summary: text("summary", 500),
    description: text("description", 10000),
    details: normalizeProductDetails(value.details, listing.variants),
  };
}
export function listingContent(listing: PortalListing): ListingContent {
  return normalizeListingContent(
    {
      name: listing.name,
      summary: listing.summary,
      description: listing.description,
      details: listing.details,
    },
    listing,
  );
}
export function listingChangeIsStale(
  change: ListingChange,
  listing: PortalListing,
) {
  return (
    listing.status !== "published" ||
    change.baseContentVersion !== (listing.contentVersion ?? 1) ||
    JSON.stringify(normalizeListingContent(change.baseContent, listing)) !==
      JSON.stringify(listingContent(listing))
  );
}
export function createListingChange(
  id: string,
  listing: PortalListing,
  account: PortalAccount | null,
  now: string,
): ListingChange {
  if (
    account?.role !== "supplier" ||
    !account.brandId ||
    account.brandId !== listing.brandId ||
    listing.status !== "published"
  )
    throw new ProductInputError(
      "Choose a published product from your own brand.",
    );
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new ProductInputError("Use a valid content update reference.");
  return {
    id,
    listingId: listing.id,
    brandId: listing.brandId,
    createdBy: account.id,
    baseContentVersion: listing.contentVersion ?? 1,
    baseContent: listingContent(listing),
    proposedContent: listingContent(listing),
    status: "draft",
    revision: 1,
    reviewNote: "",
    reviewedBy: null,
    createdAt: now,
    updatedAt: now,
    submittedAt: null,
    reviewedAt: null,
  };
}
export function advanceListingChange(input: {
  account: PortalAccount | null;
  change: ListingChange;
  listing: PortalListing;
  revision: number;
  action: ListingChangeAction;
  content?: unknown;
  note?: string;
  now: string;
}) {
  const { account, change, listing, revision, action, now } = input;
  if (
    !account ||
    change.listingId !== listing.id ||
    change.brandId !== listing.brandId ||
    (account.role === "supplier" && account.brandId !== change.brandId)
  )
    throw new ProductInputError("Content update access required.");
  if (!Number.isSafeInteger(revision) || revision !== change.revision)
    throw new ProductInputError(
      "This content update changed. Refresh before trying again.",
    );
  if (!activeListingChange(change))
    throw new ProductInputError("This content update is closed.");
  const next: ListingChange = structuredClone(change);
  let published = listing;
  if (action === "save" || action === "submit" || action === "withdraw") {
    if (account.role !== "supplier")
      throw new ProductInputError("Supplier action required.");
    if (action === "withdraw") next.status = "withdrawn";
    else {
      if (!["draft", "rejected"].includes(change.status))
        throw new ProductInputError("This update is locked during review.");
      if (action === "save")
        next.proposedContent = normalizeListingContent(input.content, listing);
      else {
        if (listingChangeIsStale(change, listing))
          throw new ProductInputError(
            "The published content changed. Withdraw this update and start a fresh one.",
          );
        if (
          JSON.stringify(change.baseContent) ===
          JSON.stringify(change.proposedContent)
        )
          throw new ProductInputError(
            "Change at least one content field before submitting.",
          );
        next.status = "pending_review";
        next.submittedAt = now;
      }
    }
  } else {
    if (account.role !== "admin" || change.status !== "pending_review")
      throw new ProductInputError(
        "An admin must review a submitted content update.",
      );
    const note = (input.note ?? "").trim();
    if (note.length > 2000 || (action === "reject" && !note))
      throw new ProductInputError(
        "Add a decision note when requesting changes (2000 characters maximum).",
      );
    next.reviewNote = note;
    next.reviewedBy = account.id;
    next.reviewedAt = now;
    if (action === "reject") next.status = "rejected";
    else if (action === "approve") {
      if (listingChangeIsStale(change, listing))
        throw new ProductInputError(
          "The published content changed. Ask the supplier to start a fresh update.",
        );
      published = {
        ...listing,
        ...normalizeListingContent(change.proposedContent, listing),
        contentVersion: (listing.contentVersion ?? 1) + 1,
        revision: (listing.revision ?? 0) + 1,
        updatedAt: now,
        reviewedAt: now,
      };
      next.status = "applied";
    } else throw new ProductInputError("Unsupported content update action.");
  }
  next.revision++;
  next.updatedAt = now;
  return { change: next, listing: published };
}
