"use client";

import { createContext } from "react";
import type { PortalAccount, PortalListing } from "@/lib/portal";
import type { Brand, Product, Variant } from "@/lib/types";
import type { CatalogImportProduct } from "@/lib/catalog-import";
import type { AccountActionResult, SignupDestination } from "@/lib/account-access";
import type {
  ListingChange,
  ListingChangeAction,
  ListingContent,
} from "@/lib/listing-changes";
import type {
  PortalIdentity,
  SupplierApplication,
  SupplierApplicationInput,
} from "@/lib/supplier-applications";

export type DraftInput = Pick<
  PortalListing,
  "name" | "summary" | "description" | "category" | "color"
>;
export type DraftPatch = Partial<
  DraftInput &
    Pick<PortalListing, "variants" | "variantKind" | "images" | "details">
>;

export type PortalContextValue = {
  mode: "demo" | "supabase";
  hydrated: boolean;
  signedIn: boolean;
  error: string | null;
  storageWarning?: string | null;
  account: PortalAccount | null;
  identity: PortalIdentity | null;
  recoveryStatus: "none" | "ready" | "invalid" | "complete";
  confirmationLinkInvalid: boolean;
  resendConfirmation: (
    email: string,
    destination: SignupDestination,
  ) => Promise<AccountActionResult>;
  requestPasswordReset: (email: string) => Promise<AccountActionResult>;
  saveDisplayName: (name: string) => Promise<AccountActionResult>;
  updateRecoveredPassword: (
    password: string,
    confirmation: string,
  ) => Promise<AccountActionResult>;
  brands: Brand[];
  applications: SupplierApplication[];
  demoAccounts: PortalAccount[];
  startDemoApplication: () => void;
  startBuyerDemo: () => void;
  signUpWithPassword: (
    email: string,
    password: string,
    destination?: SignupDestination,
  ) => Promise<"signed_in" | "confirmation_required" | "error">;
  submitApplication: (
    input: SupplierApplicationInput,
    expectedRevision?: number,
  ) => Promise<SupplierApplication | null>;
  reviewApplication: (
    id: string,
    revision: number,
    decision: "approved" | "rejected",
    note: string,
  ) => Promise<SupplierApplication | null>;
  listings: PortalListing[];
  listingChanges: ListingChange[];
  createContentUpdate: (
    listingId: string,
    id: string,
  ) => Promise<ListingChange | null>;
  advanceContentUpdate: (
    id: string,
    revision: number,
    action: ListingChangeAction,
    data?: { content?: ListingContent; note?: string },
  ) => Promise<ListingChange | null>;
  publishedProducts: Product[];
  catalogProducts: Product[];
  signIn: (accountId: string) => void;
  signInWithPassword: (email: string, password: string) => Promise<boolean>;
  signOut: () => void | Promise<void>;
  refresh: () => void | Promise<void>;
  createDraft: (input: DraftInput) => Promise<PortalListing | null>;
  importCatalog: (
    products: CatalogImportProduct[],
  ) => Promise<PortalListing[] | null>;
  updateDraft: (id: string, patch: DraftPatch) => Promise<PortalListing | null>;
  addPhoto: (id: string, file: File) => Promise<PortalListing | null>;
  removePhoto: (id: string, path: string) => Promise<PortalListing | null>;
  updateStock: (
    id: string,
    variants: Variant[],
  ) => Promise<PortalListing | null>;
  setListingVisibility: (
    id: string,
    revision: number,
    paused: boolean,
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
