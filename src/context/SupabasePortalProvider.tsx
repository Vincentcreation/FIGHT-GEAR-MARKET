"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase/client";
import {
  addListingPhoto,
  insertDraft,
  insertImportedDrafts,
  readPortal,
  removeListingPhoto,
  reviewDraft,
  saveDraft,
  saveStock,
  submitDraft,
  type PortalSnapshot,
} from "@/lib/supabase/portal";
import { PortalContext, type PortalContextValue } from "./portal-context";
import type { PortalListing } from "@/lib/portal";
import { ProductInputError } from "@/lib/product-validation";
import {
  assertImportConflicts,
  prepareImportedDrafts,
  type CatalogImportProduct,
} from "@/lib/catalog-import";
import {
  decideSupplierApplication,
  submitSupplierApplication,
} from "@/lib/supabase/applications";
import type {
  PortalIdentity,
  SupplierApplication,
} from "@/lib/supplier-applications";

const emptySnapshot: PortalSnapshot = {
  account: null,
  listings: [],
  products: [],
  brands: [],
  applications: [],
};

export function SupabasePortalProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const latest = useRef(snapshot);
  const userId = useRef<string | null>(null);
  const version = useRef(0);
  const mounted = useRef(false);
  const writing = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [identity, setIdentity] = useState<PortalIdentity | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const request = ++version.current;
    try {
      const result = await readPortal(getBrowserSupabase(), userId.current);
      if (!mounted.current || request !== version.current) return;
      latest.current = result;
      setSnapshot(result);
      setError(null);
    } catch {
      if (mounted.current && request === version.current) {
        setError(
          "Could not load marketplace data. Check the connection and try again.",
        );
      }
    } finally {
      if (mounted.current && request === version.current) setHydrated(true);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    let timer: ReturnType<typeof setTimeout>;
    let unsubscribe = () => {};
    try {
      const { data } = getBrowserSupabase().auth.onAuthStateChange(
        (_event, session) => {
          const nextUser = session?.user.id ?? null;
          if (nextUser !== userId.current) {
            ++version.current;
            userId.current = nextUser;
            latest.current = {
              ...latest.current,
              account: null,
              listings: [],
              applications: [],
            };
            setSnapshot(latest.current);
            setHydrated(false);
          }
          setSignedIn(nextUser !== null);
          setIdentity(
            session?.user
              ? { id: session.user.id, email: session.user.email ?? "" }
              : null,
          );
          clearTimeout(timer);
          // Query outside the auth callback so token refresh can release its lock.
          timer = setTimeout(() => void load(), 0);
        },
      );
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      setError(
        "Marketplace connection is not configured. Please contact the marketplace team.",
      );
      setHydrated(true);
    }
    return () => {
      mounted.current = false;
      // This ref is a request counter shared across loads, not a DOM ref.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++version.current;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [load]);

  useEffect(() => {
    if (hydrated) void load();
    // Refresh when navigating, including returning to the public catalog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, load]);

  useEffect(() => {
    const focus = () => void load();
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [load]);

  async function mutate(
    operation: () => Promise<PortalListing>,
  ): Promise<PortalListing | null> {
    if (writing.current || !latest.current.account) return null;
    writing.current = true;
    const owner = userId.current;
    setError(null);
    try {
      const result = await operation();
      if (!mounted.current || owner !== userId.current) return null;
      const listings = [
        result,
        ...latest.current.listings.filter(
          (listing) => listing.id !== result.id,
        ),
      ];
      const products = latest.current.products.filter(
        (product) => product.id !== result.id,
      );
      if (result.status === "published") products.unshift(result);
      // Invalidate reads started before the write completed.
      ++version.current;
      latest.current = { ...latest.current, listings, products };
      setSnapshot(latest.current);
      return result;
    } catch (error) {
      if (mounted.current && owner === userId.current) {
        setError(
          error instanceof ProductInputError
            ? error.message
            : "Could not save this change. Refresh the listing and check its status before trying again.",
        );
      }
      return null;
    } finally {
      writing.current = false;
    }
  }

  async function importCatalog(
    products: CatalogImportProduct[],
  ): Promise<PortalListing[] | null> {
    const current = latest.current.account;
    if (writing.current || current?.role !== "supplier" || !current.brandId)
      return null;
    writing.current = true;
    const owner = userId.current;
    setError(null);
    try {
      const drafts = await prepareImportedDrafts(current.brandId, products);
      if (!mounted.current || owner !== userId.current) return null;
      assertImportConflicts(
        drafts,
        latest.current.listings.filter(
          (listing) => listing.brandId === current.brandId,
        ),
      );
      const imported = await insertImportedDrafts(getBrowserSupabase(), drafts);
      if (!mounted.current || owner !== userId.current) return null;
      ++version.current;
      latest.current = {
        ...latest.current,
        listings: [...imported, ...latest.current.listings],
      };
      setSnapshot(latest.current);
      return imported;
    } catch (error) {
      if (mounted.current && owner === userId.current)
        setError(
          error instanceof ProductInputError
            ? error.message
            : "Import could not be confirmed. Refresh your supplier workspace before retrying with the same product keys.",
        );
      return null;
    } finally {
      writing.current = false;
    }
  }

  async function signInWithPassword(email: string, password: string) {
    setError(null);
    try {
      const result = await getBrowserSupabase().auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (result.error) throw result.error;
      return true;
    } catch {
      setError(
        "Could not sign in. Check your email and password and try again.",
      );
      return false;
    }
  }

  async function signOut() {
    try {
      const result = await getBrowserSupabase().auth.signOut({
        scope: "local",
      });
      if (result.error) throw result.error;
    } catch {
      setError("Could not sign out. Please try again.");
    }
  }

  async function mutateApplication(
    operation: () => Promise<SupplierApplication>,
  ) {
    const owner = userId.current;
    if (writing.current || !owner) return null;
    writing.current = true;
    setError(null);
    try {
      const result = await operation();
      if (!mounted.current || owner !== userId.current) return null;
      await load();
      return owner === userId.current ? result : null;
    } catch (error) {
      if (mounted.current && owner === userId.current)
        setError(
          error instanceof ProductInputError
            ? error.message
            : "Could not save the application. Refresh and check its status or brand name before trying again.",
        );
      return null;
    } finally {
      writing.current = false;
    }
  }

  async function signUpWithPassword(
    email: string,
    password: string,
    destination: "sell" | "account" = "sell",
  ): Promise<"signed_in" | "confirmation_required" | "error"> {
    setError(null);
    try {
      const { data, error } = await getBrowserSupabase().auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo:
            window.location.origin +
            (destination === "account" ? "/account" : "/sell"),
        },
      });
      if (error) throw error;
      return data.session ? "signed_in" : "confirmation_required";
    } catch {
      setError(
        "Could not create the account. Try signing in or use a different password.",
      );
      return "error";
    }
  }

  const { account, listings, products } = snapshot;
  const value: PortalContextValue = {
    mode: "supabase",
    hydrated,
    signedIn,
    error,
    account,
    identity,
    brands: snapshot.brands,
    applications: snapshot.applications,
    demoAccounts: [],
    startDemoApplication: () => {},
    startBuyerDemo: () => {},
    signUpWithPassword,
    submitApplication: (input, expectedRevision) =>
      mutateApplication(() => {
        if (!userId.current) throw new Error("Sign in required.");
        const current = latest.current.applications.find(
          (application) => application.userId === userId.current,
        );
        return submitSupplierApplication(
          getBrowserSupabase(),
          userId.current,
          input,
          current,
          expectedRevision,
        );
      }),
    reviewApplication: (id, revision, decision, note) =>
      mutateApplication(() =>
        decideSupplierApplication(
          getBrowserSupabase(),
          id,
          revision,
          decision,
          note,
        ),
      ),
    listings,
    publishedProducts: products,
    catalogProducts: products,
    signIn: () => {},
    signInWithPassword,
    signOut,
    refresh: load,
    createDraft: (input) =>
      mutate(() => {
        const current = latest.current.account;
        if (current?.role !== "supplier" || !current.brandId)
          throw new Error("Supplier access required.");
        return insertDraft(getBrowserSupabase(), current.brandId, input);
      }),
    importCatalog,
    updateDraft: (id, patch) =>
      mutate(() => {
        const current = latest.current.listings.find(
          (listing) => listing.id === id,
        );
        if (!current) throw new Error("Listing unavailable.");
        return saveDraft(getBrowserSupabase(), current, patch);
      }),
    addPhoto: (id, file) =>
      mutate(() => {
        const current = latest.current.listings.find(
          (listing) => listing.id === id,
        );
        if (!current || !["draft", "rejected"].includes(current.status))
          throw new ProductInputError(
            "Photos can be changed in drafts and rejected listings.",
          );
        return addListingPhoto(getBrowserSupabase(), current, file);
      }),
    removePhoto: (id, path) =>
      mutate(() => {
        const current = latest.current.listings.find(
          (listing) => listing.id === id,
        );
        if (!current || !["draft", "rejected"].includes(current.status))
          throw new ProductInputError(
            "Photos can be changed in drafts and rejected listings.",
          );
        return removeListingPhoto(getBrowserSupabase(), current, path);
      }),
    updateStock: (id, variants) =>
      mutate(() => {
        const current = latest.current.listings.find(
          (listing) => listing.id === id,
        );
        if (!current) throw new Error("Listing unavailable.");
        return saveStock(getBrowserSupabase(), current, variants);
      }),
    submitForReview: (id) =>
      mutate(() => {
        const current = latest.current.listings.find(
          (listing) => listing.id === id,
        );
        if (!current) throw new Error("Listing unavailable.");
        return submitDraft(getBrowserSupabase(), current);
      }),
    reviewListing: (id, decision, note = "") =>
      mutate(() => {
        const current = latest.current.listings.find(
          (listing) => listing.id === id,
        );
        if (!current) throw new Error("Listing unavailable.");
        return reviewDraft(getBrowserSupabase(), current, decision, note);
      }),
    getListing: (id) => listings.find((listing) => listing.id === id),
    getProductBySlug: (slug) =>
      products.find((product) => product.slug === slug),
    listingsForCurrentSupplier:
      account?.role === "supplier"
        ? listings.filter((listing) => listing.brandId === account.brandId)
        : [],
    pendingReviews: listings.filter(
      (listing) => listing.status === "pending_review",
    ),
  };
  return (
    <PortalContext.Provider value={value}>{children}</PortalContext.Provider>
  );
}
