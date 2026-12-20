"use client";

import { createContext } from "react";
import type { PortalAccount, PortalListing } from "@/lib/portal";
import type { Product, Variant } from "@/lib/types";

export type DraftInput = Pick<
  PortalListing,
  "name" | "summary" | "description" | "category" | "color"
>;
export type DraftPatch = Partial<
  DraftInput & Pick<PortalListing, "variants" | "variantKind" | "images">
>;

export type PortalContextValue = {
  mode: "demo" | "supabase";
  hydrated: boolean;
  signedIn: boolean;
  error: string | null;
  account: PortalAccount | null;
  listings: PortalListing[];
  publishedProducts: Product[];
  catalogProducts: Product[];
  signIn: (accountId: string) => void;
  signInWithPassword: (email: string, password: string) => Promise<boolean>;
  signOut: () => void | Promise<void>;
  refresh: () => void | Promise<void>;
  createDraft: (input: DraftInput) => Promise<PortalListing | null>;
  updateDraft: (id: string, patch: DraftPatch) => Promise<PortalListing | null>;
  addPhoto: (id: string, file: File) => Promise<PortalListing | null>;
  removePhoto: (id: string, path: string) => Promise<PortalListing | null>;
  updateStock: (
    id: string,
    variants: Variant[],
  ) => Promise<PortalListing | null>;
  submitForReview: (id: string) => Promise<PortalListing | null>;
  reviewListing: (
    id: string,
    decision: "published" | "rejected",
    note?: string,
  ) => Promise<PortalListing | null>;
  getListing: (id: string) => PortalListing | undefined;
  getProductBySlug: (slug: string) => Product | undefined;
  listingsForCurrentSupplier: PortalListing[];
  pendingReviews: PortalListing[];
};

export const PortalContext = createContext<PortalContextValue | null>(null);
