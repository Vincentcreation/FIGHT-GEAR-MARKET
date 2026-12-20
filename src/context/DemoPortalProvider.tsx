"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { products as seedProducts } from "@/data/catalog";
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
import {
  canManageListing,
  defaultVariantKind,
  defaultVariants,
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

const SESSION_KEY = "fgm-portal-session";
const LISTINGS_KEY = "fgm-portal-listings";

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
  const [account, setAccount] = useState<PortalAccount | null>(null);
  const [listings, setListings] = useState<PortalListing[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestListings = useRef<PortalListing[]>([]);

  const storeListing = useCallback((listing: PortalListing) => {
    const previous = latestListings.current;
    const next = previous.some((item) => item.id === listing.id)
      ? previous.map((item) => (item.id === listing.id ? listing : item))
      : [listing, ...previous];
    latestListings.current = next;
    setListings(next);
  }, []);

  useEffect(() => {
    const savedAccountId = readJson<string | null>(SESSION_KEY, null);
    const savedListings = readJson<PortalListing[]>(LISTINGS_KEY, []);
    setAccount(
      PORTAL_ACCOUNTS.find((entry) => entry.id === savedAccountId) ?? null,
    );
    latestListings.current = savedListings;
    setListings(savedListings);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (account)
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(account.id));
    else window.localStorage.removeItem(SESSION_KEY);
  }, [account, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(LISTINGS_KEY, JSON.stringify(listings));
  }, [listings, hydrated]);

  const signIn = useCallback((accountId: string) => {
    const next =
      PORTAL_ACCOUNTS.find((entry) => entry.id === accountId) ?? null;
    setAccount(next);
    setError(null);
  }, []);

  const signOut = useCallback(() => {
    setAccount(null);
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
        variants: defaultVariants(variantKind),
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
            ? defaultVariants(variantKind)
            : current.variants),
        updatedAt: new Date().toISOString(),
      };
      try {
        validateVariants(updated.variants);
        validateImages(updated.id, updated.brandId, updated.images ?? []);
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
    () =>
      listings
        .filter((listing) => listing.status === "published")
        .map(listingToProduct),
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

  const value: PortalContextValue = {
    mode: "demo",
    signedIn: account !== null,
    error,
    signInWithPassword: async () => false,
    refresh: () => {
      const saved = readJson<PortalListing[]>(LISTINGS_KEY, []);
      latestListings.current = saved;
      setListings(saved);
      setError(null);
    },

    hydrated,
    account,
    listings,
    publishedProducts,
    catalogProducts,
    signIn,
    signOut,
    createDraft,
    updateDraft,
    addPhoto,
    removePhoto,
    updateStock,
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
