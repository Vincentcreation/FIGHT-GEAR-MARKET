"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { usePortal } from "@/context/PortalContext";
import type { PortalRole } from "@/lib/portal";

export function PortalGate({
  role,
  children,
  showError = true,
}: {
  role: PortalRole | PortalRole[];
  children: ReactNode;
  showError?: boolean;
}) {
  const { account, hydrated, mode, signedIn, error, refresh } = usePortal();
  const allowed = Array.isArray(role) ? role : [role];

  if (!hydrated) {
    return <p className="muted">Loading portal…</p>;
  }

  if (error && !account) {
    return (
      <div className="empty-state" role="alert">
        <p>{error}</p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void refresh()}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!account && signedIn) {
    return (
      <div className="empty-state">
        <h1>Marketplace access pending</h1>
        <p>The marketplace team will assign your supplier or admin access.</p>
        <div className="action-row">
          <Link href="/sell" className="btn btn-primary">
            Your supplier application
          </Link>
          <Link href="/portal" className="btn btn-secondary">
            Your account
          </Link>
        </div>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="empty-state">
        <h1>Sign in required</h1>
        <p>
          {mode === "demo"
            ? "Choose a demo account on the portal sign-in page."
            : "Sign in with your marketplace account to continue."}
        </p>
        <Link href="/portal" className="btn btn-primary">
          Open portal sign-in
        </Link>
      </div>
    );
  }

  if (!allowed.includes(account.role)) {
    return (
      <div className="empty-state">
        <h1>Access denied</h1>
        <p>
          Signed in as {account.name}. This page is limited to{" "}
          {allowed.join(" or ")} accounts.
        </p>
        <Link href="/portal" className="btn btn-primary">
          Switch account
        </Link>
      </div>
    );
  }

  return (
    <>
      {showError && error ? (
        <div className="callout" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refresh()}
          >
            Refresh listing
          </button>
        </div>
      ) : null}
      {children}
    </>
  );
}
