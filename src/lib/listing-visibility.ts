import type { PortalAccount, PortalListing } from "./portal";
import { ProductInputError } from "./product-validation";

export function isListingLive(
  listing: Pick<PortalListing, "status" | "paused">,
) {
  return listing.status === "published" && !listing.paused;
}
export function listingShopVisibility(
  listing: Pick<PortalListing, "status" | "paused">,
) {
  return listing.status !== "published"
    ? "unpublished"
    : listing.paused
      ? "paused"
      : "live";
}
export function changeListingVisibility(
  account: PortalAccount | null,
  listing: PortalListing,
  revision: number,
  paused: boolean,
  now: string,
): PortalListing {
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
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    revision !== (listing.revision ?? 1)
  )
    throw new ProductInputError(
      "This product changed. Refresh before changing its shop visibility.",
    );
  if (typeof paused !== "boolean" || paused === (listing.paused ?? false))
    throw new ProductInputError(
      "Refresh to check the product's current shop visibility.",
    );
  return { ...listing, paused, revision: revision + 1, updatedAt: now };
}
