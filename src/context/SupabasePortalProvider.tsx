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
  insertDraft,
  readPortal,
  reviewDraft,
  saveDraft,
  submitDraft,
  type PortalSnapshot,
} from "@/lib/supabase/portal";
import { PortalContext, type PortalContextValue } from "./portal-context";
import type { PortalListing } from "@/lib/portal";

const emptySnapshot: PortalSnapshot = {
  account: null,
  listings: [],
  products: [],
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
            latest.current = { ...latest.current, account: null, listings: [] };
            setSnapshot(latest.current);
            setHydrated(false);
          }
          setSignedIn(nextUser !== null);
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
    } catch {
      if (mounted.current && owner === userId.current) {
        setError(
          "Could not save this change. Refresh the listing and check its status before trying again.",
        );
      }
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

  const { account, listings, products } = snapshot;
  const value: PortalContextValue = {
    mode: "supabase",
    hydrated,
    signedIn,
    error,
    account,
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
    updateDraft: (id, patch) =>
      mutate(() => {
        const current = latest.current.listings.find(
          (listing) => listing.id === id,
        );
        if (!current) throw new Error("Listing unavailable.");
        return saveDraft(getBrowserSupabase(), current, patch);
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
