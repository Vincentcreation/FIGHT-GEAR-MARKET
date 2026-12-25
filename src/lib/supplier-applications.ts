import type { Brand } from "./types";
import { slugify } from "./portal";
import { ProductInputError } from "./product-validation";

export type PortalIdentity = {
  id: string;
  email: string;
  displayName?: string;
};
export type SupplierApplicationInput = {
  brandName: string;
  tagline: string;
  origin: string;
  description: string;
  website: string;
  accent: string;
  contactName: string;
  contactEmail: string;
  authorized: boolean;
};
export type SupplierApplication = SupplierApplicationInput & {
  id: string;
  userId: string;
  status: "pending" | "approved" | "rejected";
  revision: number;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
  reviewNote: string;
  brandId?: string;
};
export const DEMO_APPLICANT: PortalIdentity = {
  id: "demo-applicant",
  email: "applicant@example.test",
};

export function normalizeApplication(
  input: SupplierApplicationInput,
): SupplierApplicationInput {
  const value = {
    ...input,
    brandName: input.brandName.trim(),
    tagline: input.tagline.trim(),
    origin: input.origin.trim(),
    description: input.description.trim(),
    contactName: input.contactName.trim(),
    contactEmail: input.contactEmail.trim().toLowerCase(),
    website: input.website.trim(),
  };
  if (
    !value.brandName ||
    value.brandName.length > 200 ||
    !value.origin ||
    value.origin.length > 200 ||
    !value.description ||
    value.description.length > 5000 ||
    value.tagline.length > 200
  )
    throw new ProductInputError(
      "Enter your brand name, location and description within the indicated limits.",
    );
  if (
    !value.contactName ||
    value.contactName.length > 200 ||
    value.contactEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.contactEmail)
  )
    throw new ProductInputError(
      "Enter a contact name and a valid business email.",
    );
  if (!value.authorized)
    throw new ProductInputError(
      "Confirm that you are authorized to represent this brand.",
    );
  if (!/^#[0-9a-f]{6}$/i.test(value.accent))
    throw new ProductInputError("Choose a valid brand color.");
  if (value.website) {
    try {
      const url = new URL(value.website);
      if (
        url.protocol !== "https:" ||
        !url.hostname ||
        url.username ||
        url.password ||
        url.href.length > 2048
      )
        throw new Error();
      value.website = url.href;
    } catch {
      throw new ProductInputError(
        "Use a complete HTTPS website address, or leave it blank.",
      );
    }
  }
  return value;
}

export function applicationToBrand(application: SupplierApplication): Brand {
  return {
    id: application.brandId ?? `brand-${application.id}`,
    slug: `${slugify(application.brandName) || "brand"}-${application.id}`,
    name: application.brandName,
    tagline: application.tagline,
    origin: application.origin,
    description: application.description,
    website: application.website,
    accent: application.accent,
  };
}
