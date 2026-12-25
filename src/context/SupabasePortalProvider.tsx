"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  accountErrorMessage,
  PASSWORD_RESET_PATH,
  readDisplayName,
  recoveryCallbackHasError,
  recoveryMarkerIsValid,
  RECOVERY_STORAGE_KEY,
  RECOVERY_WINDOW_MS,
  type AccountActionResult,
  type SignupDestination,
} from "@/lib/account-access";
import {
  createAccount,
  resendAccountConfirmation,
  requestAccountReset,
  saveAccountDisplayName,
  updateAccountPassword,
} from "@/lib/supabase/account-access";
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
  setListingVisibility,
  type PortalSnapshot,
} from "@/lib/supabase/portal";
import { PortalContext, type PortalContextValue } from "./portal-context";
import type { PortalListing } from "@/lib/portal";
import { ProductInputError } from "@/lib/product-validation";
import {
  createContentUpdate,
  advanceContentUpdate,
} from "@/lib/supabase/listing-changes";
import type { ListingChange } from "@/lib/listing-changes";
import { isListingLive } from "@/lib/listing-visibility";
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
  listingChanges: [],
};

export function SupabasePortalProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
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
  const [recoveryStatus, setRecoveryStatus] = useState<
    "none" | "ready" | "invalid" | "complete"
  >("none");
  const recovery = useRef<{ userId: string; expiresAt: number } | null>(null);
  const accountWriting = useRef(false);
  const authWriting = useRef(false);
  const [confirmationLinkInvalid, setConfirmationLinkInvalid] = useState(false);

  const clearRecovery = useCallback(() => {
    recovery.current = null;
    setRecoveryStatus("none");
    try {
      window.sessionStorage.removeItem(RECOVERY_STORAGE_KEY);
    } catch {
      /* This tab can still finish recovery without storage. */
    }
  }, []);

  const load = useCallback(async () => {
    const request = ++version.current;
    try {
      const owner = userId.current;
      if (owner) {
        const { data, error } = await getBrowserSupabase().auth.getUser();
        if (error || data.user?.id !== owner)
          throw new Error("Account session could not be verified.");
        if (
          !mounted.current ||
          request !== version.current ||
          owner !== userId.current
        )
          return;
        setIdentity({
          id: data.user.id,
          email: data.user.email ?? "",
          displayName: readDisplayName(data.user.user_metadata?.display_name),
        });
      }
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
    const consumeIncomingHash = () => {
      if (![PASSWORD_RESET_PATH, "/account", "/sell", "/account/confirm-email"].includes(window.location.pathname)) return;
      const params = new URLSearchParams(window.location.hash.slice(1));
      if (
        params.has("access_token") ||
        recoveryCallbackHasError("", window.location.hash)
      ) {
        // A fragment-only navigation keeps the document alive. Reinitialize the SDK
        // through a full load rather than parsing or exchanging credentials ourselves.
        window.location.reload();
      }
    };
    window.addEventListener("hashchange", consumeIncomingHash);
    const invalidRecovery =
      window.location.pathname === PASSWORD_RESET_PATH &&
      recoveryCallbackHasError(window.location.search, window.location.hash);
    if (
      ["/account", "/sell", "/account/confirm-email"].includes(window.location.pathname) &&
      recoveryCallbackHasError(window.location.search, window.location.hash)
    ) {
      setConfirmationLinkInvalid(true);
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
    const incomingRecovery =
      window.location.pathname === PASSWORD_RESET_PATH &&
      (new URLSearchParams(window.location.hash.slice(1)).has("access_token") ||
        new URLSearchParams(window.location.search).has("code"));
    if (incomingRecovery) clearRecovery();
    if (invalidRecovery) {
      clearRecovery();
      setRecoveryStatus("invalid");
      // Never echo provider error descriptions or retain callback credentials in the URL.
      window.history.replaceState(
        window.history.state,
        "",
        PASSWORD_RESET_PATH,
      );
    }
    try {
      const { data } = getBrowserSupabase().auth.onAuthStateChange(
        (event, session) => {
          const nextUser = session?.user.id ?? null;
          if (
            !nextUser ||
            (recovery.current && recovery.current.userId !== nextUser)
          ) {
            clearRecovery();
            if (invalidRecovery) setRecoveryStatus("invalid");
          }
          if (nextUser && !invalidRecovery && event === "PASSWORD_RECOVERY") {
            recovery.current = {
              userId: nextUser,
              expiresAt: Date.now() + RECOVERY_WINDOW_MS,
            };
            setRecoveryStatus("ready");
            try {
              window.sessionStorage.setItem(
                RECOVERY_STORAGE_KEY,
                JSON.stringify(recovery.current),
              );
            } catch {
              /* Recovery remains available in this mounted tab. */
            }
          } else if (
            nextUser &&
            !invalidRecovery &&
            !incomingRecovery &&
            event === "INITIAL_SESSION"
          ) {
            try {
              const marker = JSON.parse(
                window.sessionStorage.getItem(RECOVERY_STORAGE_KEY) ?? "null",
              );
              if (recoveryMarkerIsValid(marker, nextUser, Date.now())) {
                recovery.current = marker;
                setRecoveryStatus("ready");
              } else clearRecovery();
            } catch {
              clearRecovery();
            }
          } else if (
            incomingRecovery &&
            event === "INITIAL_SESSION" &&
            !recovery.current
          ) {
            // An invalid incoming link must not reuse a previous tab marker.
            setRecoveryStatus("invalid");
            window.history.replaceState(
              window.history.state,
              "",
              PASSWORD_RESET_PATH,
            );
          }
          if (nextUser !== userId.current) {
            ++version.current;
            userId.current = nextUser;
            latest.current = {
              ...latest.current,
              account: null,
              listings: [],
              applications: [],
              listingChanges: [],
            };
            setSnapshot(latest.current);
            setHydrated(false);
          }
          setSignedIn(nextUser !== null);
          setIdentity(
            session?.user
              ? {
                  id: session.user.id,
                  email: session.user.email ?? "",
                  displayName: readDisplayName(
                    session.user.user_metadata?.display_name,
                  ),
                }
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
      window.removeEventListener("hashchange", consumeIncomingHash);
    };
  }, [load, clearRecovery]);

  useEffect(() => {
    if (recoveryStatus === "ready" && pathname !== PASSWORD_RESET_PATH)
      router.replace(PASSWORD_RESET_PATH);
  }, [recoveryStatus, pathname, router]);

  useEffect(() => {
    if (recoveryStatus !== "ready" || !recovery.current) return;
    const timer = setTimeout(
      () => {
        clearRecovery();
        setRecoveryStatus("invalid");
      },
      Math.max(0, recovery.current.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [recoveryStatus, clearRecovery]);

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
      if (isListingLive(result)) products.unshift(result);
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
    if (authWriting.current) return false;
    authWriting.current = true;
    setError(null);
    clearRecovery();
    try {
      const result = await getBrowserSupabase().auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (result.error) throw result.error;
      setConfirmationLinkInvalid(false);
      return true;
    } catch (error) {
      setError(accountErrorMessage(error, "signin"));
      return false;
    } finally {
      authWriting.current = false;
    }
  }

  async function signOut() {
    try {
      const result = await getBrowserSupabase().auth.signOut({
        scope: "local",
      });
      if (result.error) throw result.error;
      clearRecovery();
    } catch {
      setError("Could not sign out. Please try again.");
    }
  }

  async function requestPasswordReset(
    email: string,
  ): Promise<AccountActionResult> {
    if (accountWriting.current)
      return {
        ok: false,
        message: "Wait for the current account change to finish.",
      };
    accountWriting.current = true;
    try {
      await requestAccountReset(
        getBrowserSupabase(),
        email,
        window.location.origin,
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, message: accountErrorMessage(error, "reset") };
    } finally {
      accountWriting.current = false;
    }
  }

  async function saveDisplayName(name: string): Promise<AccountActionResult> {
    const owner = userId.current;
    if (!owner || accountWriting.current)
      return {
        ok: false,
        message: "Sign in again before editing your profile.",
      };
    accountWriting.current = true;
    try {
      await saveAccountDisplayName(
        getBrowserSupabase(),
        owner,
        name,
        () => mounted.current && userId.current === owner,
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, message: accountErrorMessage(error, "profile") };
    } finally {
      accountWriting.current = false;
    }
  }

  async function updateRecoveredPassword(
    password: string,
    confirmation: string,
  ): Promise<AccountActionResult> {
    const owner = userId.current;
    const ready = () =>
      mounted.current &&
      userId.current === owner &&
      !!owner &&
      recoveryMarkerIsValid(recovery.current, owner, Date.now());
    if (!ready() || !owner || accountWriting.current)
      return {
        ok: false,
        message:
          "Open a fresh password reset link before choosing a new password.",
      };
    accountWriting.current = true;
    try {
      await updateAccountPassword(
        getBrowserSupabase(),
        owner,
        password,
        confirmation,
        ready,
      );
      clearRecovery();
      setRecoveryStatus("complete");
      return { ok: true };
    } catch (error) {
      return { ok: false, message: accountErrorMessage(error, "password") };
    } finally {
      accountWriting.current = false;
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

  async function mutateContentUpdate(operation: () => Promise<ListingChange>) {
    const owner = userId.current;
    if (writing.current || !owner || !latest.current.account) return null;
    writing.current = true;
    ++version.current;
    setError(null);
    try {
      const result = await operation();
      if (!mounted.current || owner !== userId.current) return null;
      const request = ++version.current;
      const fresh = await readPortal(getBrowserSupabase(), owner);
      if (
        !mounted.current ||
        owner !== userId.current ||
        request !== version.current
      )
        return null;
      latest.current = fresh;
      setSnapshot(fresh);
      return result;
    } catch (error) {
      if (mounted.current && owner === userId.current)
        setError(
          error instanceof ProductInputError
            ? error.message
            : "The content update could not be confirmed. Refresh and check its status before retrying.",
        );
      return null;
    } finally {
      writing.current = false;
    }
  }

  async function signUpWithPassword(
    email: string,
    password: string,
    destination: SignupDestination = "sell",
  ): Promise<"signed_in" | "confirmation_required" | "error"> {
    if (authWriting.current) return "error";
    authWriting.current = true;
    setError(null);
    try {
      const result = await createAccount(
        getBrowserSupabase(),
        email,
        password,
        window.location.origin,
        destination,
      );
      setConfirmationLinkInvalid(false);
      return result;
    } catch (error) {
      setError(accountErrorMessage(error, "signup"));
      return "error";
    } finally {
      authWriting.current = false;
    }
  }

  async function resendConfirmation(
    email: string,
    destination: SignupDestination,
  ): Promise<AccountActionResult> {
    if (authWriting.current)
      return { ok: false, message: "Wait for the current account request to finish." };
    authWriting.current = true;
    try {
      await resendAccountConfirmation(
        getBrowserSupabase(), email, window.location.origin, destination,
      );
      setConfirmationLinkInvalid(false);
      return { ok: true };
    } catch (error) {
      return { ok: false, message: accountErrorMessage(error, "confirmation") };
    } finally {
      authWriting.current = false;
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
    recoveryStatus,
    confirmationLinkInvalid,
    resendConfirmation,
    requestPasswordReset,
    saveDisplayName,
    updateRecoveredPassword,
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
    listingChanges: snapshot.listingChanges,
    createContentUpdate: (listingId, id) =>
      mutateContentUpdate(() =>
        createContentUpdate(getBrowserSupabase(), listingId, id),
      ),
    advanceContentUpdate: (id, revision, action, data) =>
      mutateContentUpdate(() =>
        advanceContentUpdate(getBrowserSupabase(), id, revision, action, data),
      ),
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
    setListingVisibility: (id, revision, paused) =>
      mutate(() => {
        const current = latest.current.listings.find(
          (listing) => listing.id === id,
        );
        if (!current)
          throw new ProductInputError(
            "Product unavailable. Refresh your workspace.",
          );
        return setListingVisibility(
          getBrowserSupabase(),
          current,
          revision,
          paused,
        );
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
