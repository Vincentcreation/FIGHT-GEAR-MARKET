"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { brands as seedBrands, products as seedProducts } from "@/data/catalog";
import {
  deleteDemoPhoto,
  MAX_PHOTOS,
  prepareProductPhoto,
  storeDemoPhoto,
} from "@/lib/product-images";
import {
  ProductInputError,
  validateImages,
  validateStockChange,
  validateVariants,
} from "@/lib/product-validation";
import type { Variant } from "@/lib/types";
import { DEMO_BUYER } from "@/lib/delivery";
import { normalizeProductDetails } from "@/lib/product-details";
import { BROWSER_STORAGE_WARNING, writeBrowserJson } from "@/lib/marketplace-storage";
import {
  changeListingVisibility,
  isListingLive,
} from "@/lib/listing-visibility";
import {
  activeListingChange,
  advanceListingChange,
  createListingChange,
  type ListingChange,
  type ListingChangeAction,
  type ListingContent,
} from "@/lib/listing-changes";
import {
  accountErrorMessage,
  normalizeDisplayName,
  readDisplayName,
} from "@/lib/account-access";
import {
  assertImportConflicts,
  prepareImportedDrafts,
  type CatalogImportProduct,
} from "@/lib/catalog-import";
import {
  canManageListing,
  defaultVariantKind,
  defaultVariantsForCategory,
  listingToProduct,
  PORTAL_ACCOUNTS,
  slugify,
  type ListingStatus,
  type PortalAccount,
  type PortalListing,
} from "@/lib/portal";
import {
  PortalContext,
  type DraftInput,
  type DraftPatch,
  type PortalContextValue,
} from "./portal-context";

import {
  applicationToBrand,
  DEMO_APPLICANT,
  normalizeApplication,
  type PortalIdentity,
  type SupplierApplication,
  type SupplierApplicationInput,
} from "@/lib/supplier-applications";

function approvedAccounts(
  applications: SupplierApplication[],
): PortalAccount[] {
  return applications
    .filter((application) => application.status === "approved")
    .map((application) => ({
      id: application.userId,
      role: "supplier",
      name: application.contactName,
      brandId: application.brandId,
    }));
}
const APPLICATIONS_KEY = "fgm-supplier-applications";
const SESSION_KEY = "fgm-portal-session";
const LISTINGS_KEY = "fgm-portal-listings";
const PROFILES_KEY = "fgm-demo-profiles";
// Once content updates are used, one browser write commits both the private
// proposal and the public listing. Legacy demo sessions migrate on first use.
const WORKSPACE_KEY = "fgm-content-workspace";
type ContentWorkspace = { listings: PortalListing[]; changes: ListingChange[] };

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function uniqueSlug(base: string, existing: PortalListing[]): string {
  const root = slugify(base) || "new-product";
  let candidate = root;
  let i = 2;
  const taken = new Set([
    ...seedProducts.map((product) => product.slug),
    ...existing.map((listing) => listing.slug),
  ]);
  while (taken.has(candidate)) {
    candidate = `${root}-${i}`;
    i += 1;
  }
  return candidate;
}

export function DemoPortalProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<PortalIdentity | null>(null);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [applications, setApplications] = useState<SupplierApplication[]>([]);
  const latestApplications = useRef<SupplierApplication[]>([]);
  const [account, setAccount] = useState<PortalAccount | null>(null);
  const [listings, setListings] = useState<PortalListing[]>([]);
  const [listingChanges, setListingChanges] = useState<ListingChange[]>([]);
  const latestChanges = useRef<ListingChange[]>([]);
  const contentWorkspace = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const persist = useCallback((key: string, value: unknown) => {
    if (!writeBrowserJson(key, value)) setStorageWarning(BROWSER_STORAGE_WARNING);
  }, []);
  const latestListings = useRef<PortalListing[]>([]);
  const importInProgress = useRef(false);
  const ownerSession = useRef(0);

  const storeListing = useCallback((listing: PortalListing) => {
    const previous = latestListings.current;
    const next = previous.some((item) => item.id === listing.id)
      ? previous.map((item) => (item.id === listing.id ? listing : item))
      : [listing, ...previous];
    latestListings.current = next;
    setListings(next);
  }, []);

  useEffect(() => {
    const savedProfiles = readJson<Record<string, unknown>>(PROFILES_KEY, {});
    if (
      savedProfiles &&
      typeof savedProfiles === "object" &&
      !Array.isArray(savedProfiles)
    )
      setProfileNames(
        Object.fromEntries(
          Object.entries(savedProfiles).map(([id, name]) => [
            id,
            readDisplayName(name),
          ]),
        ),
      );
    const savedAccountId = readJson<string | null>(SESSION_KEY, null);
    const workspace = readJson<ContentWorkspace | null>(WORKSPACE_KEY, null);
    contentWorkspace.current = !!workspace;
    const savedListings =
      workspace?.listings ?? readJson<PortalListing[]>(LISTINGS_KEY, []);
    latestChanges.current = workspace?.changes ?? [];
    setListingChanges(latestChanges.current);
    const savedApplications = readJson<SupplierApplication[]>(
      APPLICATIONS_KEY,
      [],
    );
    latestApplications.current = savedApplications;
    setApplications(savedApplications);
    const savedAccount =
      [...PORTAL_ACCOUNTS, ...approvedAccounts(savedApplications)].find(
        (entry) => entry.id === savedAccountId,
      ) ?? null;
    setAccount(savedAccount);
    setIdentity(
      savedAccountId === DEMO_APPLICANT.id
        ? DEMO_APPLICANT
        : savedAccountId === DEMO_BUYER.id
          ? DEMO_BUYER
          : savedAccount
            ? { id: savedAccount.id, email: savedAccount.id + "@example.test" }
            : null,
    );
    latestListings.current = savedListings;
    setListings(savedListings);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    persist(SESSION_KEY, identity?.id);
  }, [identity, hydrated, persist]);

  useEffect(() => {
    if (!hydrated) return;
    if (contentWorkspace.current)
      persist(
        WORKSPACE_KEY,
        { listings, changes: latestChanges.current },
      );
    else persist(LISTINGS_KEY, listings);
  }, [listings, hydrated, persist]);

  useEffect(() => {
    if (hydrated)
      persist(APPLICATIONS_KEY, applications);
  }, [applications, hydrated, persist]);

  const signIn = useCallback((accountId: string) => {
    ownerSession.current += 1;
    const next =
      [
        ...PORTAL_ACCOUNTS,
        ...approvedAccounts(latestApplications.current),
      ].find((entry) => entry.id === accountId) ?? null;
    setAccount(next);
    setIdentity(
      next
        ? next.id === DEMO_APPLICANT.id
          ? DEMO_APPLICANT
          : { id: next.id, email: next.id + "@example.test" }
        : null,
    );
    setError(null);
  }, []);

  const signOut = useCallback(() => {
    ownerSession.current += 1;
    setAccount(null);
    setIdentity(null);
    setError(null);
  }, []);

  const createDraft = useCallback(
    async (input: DraftInput) => {
      if (!account || account.role !== "supplier" || !account.brandId)
        return null;
      const now = new Date().toISOString();
      const variantKind = defaultVariantKind(input.category);
      const listing: PortalListing = {
        id: `listing-${Date.now().toString(36)}`,
        slug: uniqueSlug(
          `${getBrandSlug(account.brandId)}-${input.name}`,
          latestListings.current,
        ),
        brandId: account.brandId,
        category: input.category,
        name: input.name.trim(),
        summary: input.summary.trim(),
        description: input.description.trim(),
        variantKind,
        variants: defaultVariantsForCategory(input.category),
        color: input.color || "#9A1C23",
        images: [],
        status: "draft",
        createdAt: now,
        updatedAt: now,
        source: "supplier",
      };
      storeListing(listing);
      return listing;
    },
    [account, storeListing],
  );

  const updateDraft = useCallback(
    async (id: string, patch: DraftPatch) => {
      const current = latestListings.current.find(
        (listing) => listing.id === id,
      );
      if (!current || !canManageListing(account, current)) return null;
      if (current.status !== "draft" && current.status !== "rejected")
        return null;
      const category = patch.category ?? current.category;
      const variantKind = patch.variantKind ?? defaultVariantKind(category);
      const updated: PortalListing = {
        ...current,
        ...patch,
        category,
        variantKind,
        variants:
          patch.variants ??
          (category !== current.category
            ? defaultVariantsForCategory(category)
            : current.variants),
        updatedAt: new Date().toISOString(),
      };
      try {
        validateVariants(updated.variants);
        validateImages(updated.id, updated.brandId, updated.images ?? []);
        updated.details = normalizeProductDetails(
          updated.details,
          updated.variants,
        );
        setError(null);
      } catch (error) {
        setError(
          error instanceof ProductInputError
            ? error.message
            : "Could not save this draft.",
        );
        return null;
      }
      storeListing(updated);
      return updated;
    },
    [account, storeListing],
  );

  async function importCatalog(products: CatalogImportProduct[]) {
    if (
      importInProgress.current ||
      account?.role !== "supplier" ||
      !account.brandId
    )
      return null;
    importInProgress.current = true;
    const session = ownerSession.current;
    const brandId = account.brandId;
    setError(null);
    try {
      const drafts = await prepareImportedDrafts(brandId, products);
      if (session !== ownerSession.current) return null;
      const persisted = readJson<PortalListing[]>(LISTINGS_KEY, []);
      const previous = [
        ...new Map(
          [...latestListings.current, ...persisted].map((listing) => [
            listing.id,
            listing,
          ]),
        ).values(),
      ];
      assertImportConflicts(drafts, [
        ...seedProducts.filter((product) => product.brandId === brandId),
        ...previous.filter((listing) => listing.brandId === brandId),
      ]);
      const next = [...drafts, ...previous];
      // Persist the whole batch before updating the UI; storage failure saves no partial batch.
      window.localStorage.setItem(LISTINGS_KEY, JSON.stringify(next));
      latestListings.current = next;
      setListings(next);
      return drafts;
    } catch (error) {
      if (session === ownerSession.current)
        setError(
          error instanceof ProductInputError
            ? error.message
            : "Could not save this import in browser storage. Check your workspace and available storage before trying again.",
        );
      return null;
    } finally {
      importInProgress.current = false;
    }
  }

  async function addPhoto(id: string, file: File) {
    const current = latestListings.current.find((listing) => listing.id === id);
    if (
      !current ||
      !canManageListing(account, current) ||
      !["draft", "rejected"].includes(current.status)
    )
      return null;
    setError(null);
    let path: string | undefined;
    try {
      if ((current.images?.length ?? 0) >= MAX_PHOTOS)
        throw new ProductInputError("A listing can have up to six photos.");
      const photo = await prepareProductPhoto(file);
      path = `${current.brandId}/${current.id}/${crypto.randomUUID()}.webp`;
      await storeDemoPhoto(path, photo);
      const updated = await updateDraft(id, {
        images: [...(current.images ?? []), { path, alt: current.name }],
      });
      if (!updated) await deleteDemoPhoto(path);
      return updated;
    } catch (error) {
      if (path) await deleteDemoPhoto(path).catch(() => {});
      setError(
        error instanceof ProductInputError
          ? error.message
          : "Could not save this photo.",
      );
      return null;
    }
  }

  async function removePhoto(id: string, path: string) {
    const current = latestListings.current.find((listing) => listing.id === id);
    if (!current?.images?.some((image) => image.path === path)) return null;
    const updated = await updateDraft(id, {
      images: current.images.filter((image) => image.path !== path),
    });
    if (updated) await deleteDemoPhoto(path).catch(() => {});
    return updated;
  }

  async function updateStock(id: string, variants: Variant[]) {
    const current = latestListings.current.find((listing) => listing.id === id);
    if (
      !current ||
      current.status !== "published" ||
      account?.role !== "supplier" ||
      account.brandId !== current.brandId
    )
      return null;
    try {
      validateStockChange(current.variants, variants);
      const updated = {
        ...current,
        variants,
        revision: (current.revision ?? 1) + 1,
        updatedAt: new Date().toISOString(),
      };
      setError(null);
      storeListing(updated);
      return updated;
    } catch (error) {
      setError(
        error instanceof ProductInputError
          ? error.message
          : "Could not save stock.",
      );
      return null;
    }
  }

  const submitForReview = useCallback(
    async (id: string) => {
      if (account?.role !== "supplier" || !account.brandId) return null;

      const current = latestListings.current.find(
        (listing) => listing.id === id,
      );
      if (!current) return null;
      if (!canManageListing(account, current)) return null;
      if (current.status !== "draft" && current.status !== "rejected")
        return null;

      const now = new Date().toISOString();
      const updated: PortalListing = {
        ...current,
        status: "pending_review",
        submittedAt: now,
        updatedAt: now,
        reviewNote: undefined,
      };
      storeListing(updated);
      return updated;
    },
    [account, storeListing],
  );

  const reviewListing = useCallback(
    async (
      id: string,
      decision: Extract<ListingStatus, "published" | "rejected">,
      note?: string,
    ) => {
      if (account?.role !== "admin") return null;
      const current = latestListings.current.find(
        (listing) => listing.id === id,
      );
      if (!current || current.status !== "pending_review") return null;

      const now = new Date().toISOString();
      const updated: PortalListing = {
        ...current,
        status: decision,
        reviewedAt: now,
        updatedAt: now,
        reviewNote: note?.trim() || undefined,
      };
      storeListing(updated);
      return updated;
    },
    [account, storeListing],
  );

  const getListing = useCallback(
    (id: string) => listings.find((listing) => listing.id === id),
    [listings],
  );

  const publishedProducts = useMemo(
    () => listings.filter(isListingLive).map(listingToProduct),
    [listings],
  );

  const catalogProducts = useMemo(
    () => [...publishedProducts, ...seedProducts],
    [publishedProducts],
  );

  const getProductBySlug = useCallback(
    (slug: string) => catalogProducts.find((product) => product.slug === slug),
    [catalogProducts],
  );

  const listingsForCurrentSupplier = useMemo(() => {
    if (!account || account.role !== "supplier" || !account.brandId) return [];
    return listings.filter((listing) => listing.brandId === account.brandId);
  }, [account, listings]);

  const pendingReviews = useMemo(
    () => listings.filter((listing) => listing.status === "pending_review"),
    [listings],
  );

  const brands = [
    ...seedBrands,
    ...applications
      .filter((application) => application.status === "approved")
      .map(applicationToBrand),
  ];
  const storeApplication = (application: SupplierApplication) => {
    const next = [
      application,
      ...latestApplications.current.filter(
        (item) => item.id !== application.id,
      ),
    ];
    latestApplications.current = next;
    setApplications(next);
  };
  async function submitApplication(
    input: SupplierApplicationInput,
    expectedRevision?: number,
  ) {
    if (!identity || account) return null;
    setError(null);
    try {
      const value = normalizeApplication(input);
      const current = latestApplications.current.find(
        (item) => item.userId === identity.id,
      );
      if (
        current &&
        (current.status !== "rejected" || current.revision !== expectedRevision)
      )
        throw new ProductInputError(
          "Your application is locked or has changed. Refresh to check its status.",
        );
      const now = new Date().toISOString();
      const next: SupplierApplication = {
        ...value,
        id: current?.id ?? crypto.randomUUID(),
        userId: identity.id,
        status: "pending",
        revision: (current?.revision ?? 0) + 1,
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
        reviewNote: "",
      };
      storeApplication(next);
      return next;
    } catch (error) {
      setError(
        error instanceof ProductInputError
          ? error.message
          : "Could not submit this application.",
      );
      return null;
    }
  }
  async function reviewApplication(
    id: string,
    revision: number,
    decision: "approved" | "rejected",
    note: string,
  ) {
    if (account?.role !== "admin") return null;
    setError(null);
    try {
      const current = latestApplications.current.find(
        (application) => application.id === id,
      );
      if (
        !current ||
        current.status !== "pending" ||
        current.revision !== revision
      )
        throw new ProductInputError(
          "This application has changed. Refresh before reviewing.",
        );
      if (note.length > 2000 || (decision === "rejected" && !note.trim()))
        throw new ProductInputError(
          "Add a review note when rejecting an application (2000 characters maximum).",
        );
      if (
        decision === "approved" &&
        brands.some(
          (brand) =>
            brand.name.toLowerCase() === current.brandName.toLowerCase(),
        )
      )
        throw new ProductInputError(
          "This brand name is already on the marketplace. Ask the applicant to revise it.",
        );
      const now = new Date().toISOString();
      const next: SupplierApplication = {
        ...current,
        status: decision,
        revision: current.revision + 1,
        reviewNote: note.trim(),
        reviewedAt: now,
        updatedAt: now,
        brandId: decision === "approved" ? `brand-${current.id}` : undefined,
      };
      storeApplication(next);
      return next;
    } catch (error) {
      setError(
        error instanceof ProductInputError
          ? error.message
          : "Could not review this application.",
      );
      return null;
    }
  }

  function commitContentWorkspace(
    changes: ListingChange[],
    nextListings: PortalListing[],
  ) {
    window.localStorage.setItem(
      WORKSPACE_KEY,
      JSON.stringify({ changes, listings: nextListings }),
    );
    contentWorkspace.current = true;
    latestChanges.current = changes;
    latestListings.current = nextListings;
    setListingChanges(changes);
    setListings(nextListings);
  }
  async function createContentUpdate(listingId: string, id: string) {
    setError(null);
    try {
      const listing = latestListings.current.find(
        (item) => item.id === listingId,
      );
      if (!listing)
        throw new ProductInputError("Published product unavailable.");
      if (
        latestChanges.current.some(
          (item) =>
            item.id === id ||
            (item.listingId === listingId && activeListingChange(item)),
        )
      )
        throw new ProductInputError(
          "An update already exists. Refresh to continue it.",
        );
      const change = createListingChange(
        id,
        listing,
        account,
        new Date().toISOString(),
      );
      commitContentWorkspace(
        [change, ...latestChanges.current],
        latestListings.current,
      );
      return change;
    } catch (error) {
      setError(
        error instanceof ProductInputError
          ? error.message
          : "Could not save this content update in this browser.",
      );
      return null;
    }
  }
  async function advanceContentUpdate(
    id: string,
    revision: number,
    action: ListingChangeAction,
    data: { content?: ListingContent; note?: string } = {},
  ) {
    setError(null);
    try {
      const change = latestChanges.current.find((item) => item.id === id);
      const listing = latestListings.current.find(
        (item) => item.id === change?.listingId,
      );
      if (!change || !listing)
        throw new ProductInputError("Content update unavailable.");
      const next = advanceListingChange({
        account,
        change,
        listing,
        revision,
        action,
        ...data,
        now: new Date().toISOString(),
      });
      commitContentWorkspace(
        latestChanges.current.map((item) =>
          item.id === id ? next.change : item,
        ),
        latestListings.current.map((item) =>
          item.id === listing.id ? next.listing : item,
        ),
      );
      return next.change;
    } catch (error) {
      setError(
        error instanceof ProductInputError
          ? error.message
          : "Could not save this content update in this browser.",
      );
      return null;
    }
  }

  const value: PortalContextValue = {
    mode: "demo",
    storageWarning,
    signedIn: identity !== null,
    identity: identity
      ? { ...identity, displayName: profileNames[identity.id] ?? "" }
      : null,
    recoveryStatus: "none",
    requestPasswordReset: async () => ({
      ok: false,
      message:
        "Password recovery is available with connected accounts. No email is sent in the local demo.",
    }),
    updateRecoveredPassword: async () => ({
      ok: false,
      message: "Demo accounts do not use passwords.",
    }),
    saveDisplayName: async (value) => {
      if (!identity)
        return { ok: false, message: "Choose a demo account first." };
      try {
        const name = normalizeDisplayName(value);
        const next = { ...profileNames, [identity.id]: name };
        window.localStorage.setItem(PROFILES_KEY, JSON.stringify(next));
        setProfileNames(next);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: accountErrorMessage(error, "profile") };
      }
    },
    brands,
    applications: applications.filter(
      (application) =>
        account?.role === "admin" || application.userId === identity?.id,
    ),
    demoAccounts: [...PORTAL_ACCOUNTS, ...approvedAccounts(applications)],
    startDemoApplication: () => {
      ownerSession.current += 1;
      setIdentity(DEMO_APPLICANT);
      setAccount(
        approvedAccounts(latestApplications.current).find(
          (entry) => entry.id === DEMO_APPLICANT.id,
        ) ?? null,
      );
      setError(null);
    },
    startBuyerDemo: () => {
      ownerSession.current += 1;
      setAccount(null);
      setIdentity(DEMO_BUYER);
      setError(null);
    },
    signUpWithPassword: async () => "error",
    confirmationLinkInvalid: false,
    resendConfirmation: async () => ({ ok: false, message: "The local demo does not send emails." }),
    submitApplication,
    reviewApplication,
    error,
    signInWithPassword: async () => false,
    refresh: () => {
      const workspace = readJson<ContentWorkspace | null>(WORKSPACE_KEY, null);
      contentWorkspace.current = !!workspace;
      latestChanges.current = workspace?.changes ?? [];
      setListingChanges(latestChanges.current);
      const saved =
        workspace?.listings ?? readJson<PortalListing[]>(LISTINGS_KEY, []);
      latestListings.current = saved;
      setListings(saved);
      const savedApplications = readJson<SupplierApplication[]>(
        APPLICATIONS_KEY,
        [],
      );
      latestApplications.current = savedApplications;
      setApplications(savedApplications);
      if (identity?.id === DEMO_APPLICANT.id)
        setAccount(
          approvedAccounts(savedApplications).find(
            (entry) => entry.id === identity.id,
          ) ?? null,
        );
      setError(null);
    },

    hydrated,
    account,
    listings,
    listingChanges: listingChanges.filter(
      (change) =>
        account?.role === "admin" ||
        (account?.role === "supplier" && account.brandId === change.brandId),
    ),
    createContentUpdate,
    advanceContentUpdate,
    publishedProducts,
    catalogProducts,
    signIn,
    signOut,
    createDraft,
    importCatalog,
    updateDraft,
    addPhoto,
    removePhoto,
    updateStock,
    setListingVisibility: async (id, revision, paused) => {
      setError(null);
      try {
        const current = latestListings.current.find(
          (listing) => listing.id === id,
        );
        if (!current)
          throw new ProductInputError(
            "Product unavailable. Refresh your workspace.",
          );
        const next = changeListingVisibility(
          account,
          current,
          revision,
          paused,
          new Date().toISOString(),
        );
        const nextListings = latestListings.current.map((listing) =>
          listing.id === id ? next : listing,
        );
        // Use the same atomic browser snapshot as private content proposals.
        commitContentWorkspace(latestChanges.current, nextListings);
        return next;
      } catch (error) {
        setError(
          error instanceof ProductInputError
            ? error.message
            : "Shop visibility could not be saved in this browser.",
        );
        return null;
      }
    },
    submitForReview,
    reviewListing,
    getListing,
    getProductBySlug,
    listingsForCurrentSupplier,
    pendingReviews,
  };

  return (
    <PortalContext.Provider value={value}>{children}</PortalContext.Provider>
  );
}

function getBrandSlug(brandId: string): string {
  const match = brandId.replace(/^brand-/, "");
  return match || "brand";
}
