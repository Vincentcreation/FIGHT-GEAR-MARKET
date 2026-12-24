"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { usePortal } from "@/context/PortalContext";

export default function PortalSignInPage() {
  const router = useRouter();
  const {
    account,
    signIn,
    signInWithPassword,
    signOut,
    hydrated,
    signedIn,
    mode,
    error,
    refresh,
    brands,
    demoAccounts,
    recoveryStatus,
  } = usePortal();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode === "supabase" && account && recoveryStatus !== "ready")
      router.replace(account.role === "admin" ? "/admin" : "/supplier");
  }, [mode, account, recoveryStatus, router]);

  async function login(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    if (await signInWithPassword(email, password)) setPassword("");
    setBusy(false);
  }

  function choose(accountId: string) {
    signIn(accountId);
    const selected = demoAccounts.find((entry) => entry.id === accountId);
    if (selected?.role === "admin") router.push("/admin");
    else router.push("/supplier");
  }

  return (
    <div className="portal-page">
      <header className="page-intro">
        <p className="eyebrow">
          {mode === "demo" ? "Supplier portal demo" : "Supplier portal"}
        </p>
        <h1>Sign in</h1>
        <p>
          {mode === "demo"
            ? "Try the supplier and admin demo accounts to create and review product listings."
            : "Sign in to manage your brand’s products and review their publication status."}
        </p>
      </header>

      {!hydrated ? <p className="muted">Loading…</p> : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {mode === "supabase" && signedIn && hydrated && !account ? (
        <aside className="callout" role="status">
          {error
            ? "Your account is signed in. Check access again to retry loading your workspace."
            : "Your account is signed in. The marketplace team will assign your supplier or admin access."}
          <div className="action-row">
            <Link href="/sell" className="btn btn-primary">
              Apply to sell
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void refresh()}
            >
              Check access
            </button>
            <button
              type="button"
              className="text-btn"
              onClick={() => void signOut()}
            >
              Sign out
            </button>
          </div>
        </aside>
      ) : null}

      {mode === "supabase" && !signedIn ? (
        <form className="portal-form" onSubmit={login}>
          <label>
            Email
            <input
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={busy}
            />
          </label>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || !hydrated}
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <Link href="/account/forgot-password">Forgot your password?</Link>
          <Link href="/account/confirm-email?for=sell">Need a confirmation email?</Link>
        </form>
      ) : null}

      {account ? (
        <aside className="callout" role="status">
          Signed in as <strong>{account.name}</strong>.{" "}
          <button type="button" className="text-btn" onClick={signOut}>
            Sign out
          </button>
        </aside>
      ) : null}

      {mode === "demo" ? (
        <div className="account-grid">
          {demoAccounts.map((entry) => {
            const brand = entry.brandId
              ? brands.find((brand) => brand.id === entry.brandId)
              : null;
            return (
              <button
                key={entry.id}
                type="button"
                className="account-card"
                onClick={() => choose(entry.id)}
              >
                <p className="eyebrow">{entry.role}</p>
                <h2>{entry.name}</h2>
                <p className="muted">
                  {brand
                    ? `Manages ${brand.name} listings only.`
                    : "Reviews pending supplier listings."}
                </p>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="action-row" style={{ marginTop: "1.5rem" }}>
        <Link href="/sell" className="btn btn-secondary">
          Become a supplier
        </Link>
        <Link href="/catalog" className="btn btn-secondary">
          View public catalog
        </Link>
      </div>
    </div>
  );
}
