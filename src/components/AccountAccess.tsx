"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { usePortal } from "@/context/PortalContext";
import {
  normalizeDisplayName,
  validateNewPassword,
} from "@/lib/account-access";

function AccountIntro({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <header className="page-intro">
      <p className="eyebrow">Your FGM account</p>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}

export function AccountSettings() {
  const { identity, hydrated, error } = usePortal();
  return (
    <div className="portal-page account-access-page">
      <AccountIntro title="Ready for your next round.">
        Your profile, account access and order workspace in one place.
      </AccountIntro>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {!hydrated ? (
        <p className="muted">Loading account…</p>
      ) : !identity ? (
        <div className="summary-card">
          <h2>Sign in to your account</h2>
          <p>Keep your profile and private demo requests together.</p>
          <Link href="/account" className="btn btn-primary">
            Continue to sign in
          </Link>
        </div>
      ) : (
        <AccountSettingsForm key={identity.id} />
      )}
    </div>
  );
}

function AccountSettingsForm() {
  const { identity, account, mode, saveDisplayName, signOut } = usePortal();
  const [name, setName] = useState(identity?.displayName ?? "");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  useEffect(() => {
    if (!dirty && !busy) setName(identity?.displayName ?? "");
  }, [identity?.displayName, dirty, busy]);
  if (!identity) return null;
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setFeedback(null);
    try {
      normalizeDisplayName(name);
    } catch (error) {
      setFeedback({ ok: false, message: (error as Error).message });
      return;
    }
    setBusy(true);
    try {
      const result = await saveDisplayName(name);
      if (result.ok) {
        setName(normalizeDisplayName(name));
        setDirty(false);
        setFeedback({
          ok: true,
          message:
            mode === "demo"
              ? "Demo profile saved in this browser."
              : "Profile saved.",
        });
      } else setFeedback(result);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {mode === "demo" ? (
        <p className="callout">
          Local demo account. Use fictional details; profile changes stay in
          this browser and do not create a real account.
        </p>
      ) : null}
      <div className="account-settings-grid">
        <section className="summary-card" aria-labelledby="profile-title">
          <p className="eyebrow">Personal profile</p>
          <h2 id="profile-title">Your name in your corner.</h2>
          <p className="muted">
            Your profile name is separate from supplier contacts, brand names
            and existing order details.
          </p>
          <form
            className="portal-form"
            onSubmit={save}
            aria-label="Profile settings"
          >
            <label htmlFor="account-profile-name">Profile name</label>
            <input
              id="account-profile-name"
              autoComplete="nickname"
              required
              maxLength={80}
              value={name}
              disabled={busy}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
                setFeedback(null);
              }}
            />
            <button className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save profile"}
            </button>
            {feedback ? (
              <p
                role={feedback.ok ? "status" : "alert"}
                className={feedback.ok ? "callout" : "form-error"}
              >
                {feedback.message}
              </p>
            ) : null}
          </form>
        </section>
        <section className="summary-card" aria-labelledby="access-title">
          <p className="eyebrow">Account access</p>
          <h2 id="access-title">Stay connected.</h2>
          <dl className="account-details">
            <dt>Sign-in email</dt>
            <dd>{identity.email}</dd>
            <dt>Workspace</dt>
            <dd>
              {account?.role === "admin"
                ? "FGM administration"
                : account?.role === "supplier"
                  ? "Supplier and buyer"
                  : "Buyer"}
            </dd>
          </dl>
          <p className="muted">
            {mode === "demo"
              ? "Demo accounts have no password. Password recovery becomes available with connected accounts."
              : "To change your password, request a reset link and open the latest email. Your sign-in email stays the same."}
          </p>
          <div className="action-row">
            {mode === "supabase" ? (
              <Link
                className="btn btn-secondary"
                href="/account/forgot-password"
              >
                Request password reset
              </Link>
            ) : null}
            <button
              className="text-btn"
              disabled={busy}
              onClick={() => void signOut()}
            >
              Sign out
            </button>
          </div>
        </section>
      </div>
      <nav
        className="account-workspace-links action-row"
        aria-label="Account workspaces"
      >
        <Link className="btn btn-secondary" href="/requests">
          Your requests
        </Link>
        <Link className="btn btn-secondary" href="/support">
          Your support cases
        </Link>
        {account ? (
          <Link
            className="btn btn-secondary"
            href={account.role === "admin" ? "/admin" : "/supplier"}
          >
            Open {account.role === "admin" ? "admin" : "supplier"} dashboard
          </Link>
        ) : null}
        <Link className="text-btn" href="/catalog">
          Back to catalog
        </Link>
      </nav>
    </>
  );
}

export function ForgotPassword() {
  const { mode, hydrated, identity } = usePortal();
  return (
    <div className="portal-page account-access-page">
      <AccountIntro title="Back in your corner.">
        Request a link to choose a new password for your FGM account.
      </AccountIntro>
      {!hydrated ? (
        <p className="muted">Loading account…</p>
      ) : mode === "demo" ? (
        <div className="summary-card">
          <h2>Password recovery preview</h2>
          <p>
            Demo accounts do not use passwords. Connected accounts will use an
            email reset link; this local demo sends no email.
          </p>
          <Link href="/account" className="btn btn-primary">
            Back to account
          </Link>
        </div>
      ) : (
        <ForgotPasswordForm key={identity?.id ?? "anonymous"} />
      )}
      <p className="account-access-back">
        <Link href="/account">Buyer sign-in</Link>
        <span aria-hidden="true"> · </span>
        <Link href="/portal">Supplier sign-in</Link>
      </p>
    </div>
  );
}

function ForgotPasswordForm() {
  const { identity, requestPasswordReset } = usePortal();
  const [email, setEmail] = useState(identity?.email ?? "");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!remaining) return;
    const timer = setTimeout(
      () => setRemaining((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [remaining]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || remaining) return;
    setBusy(true);
    setMessage("");
    setSent(false);
    try {
      const result = await requestPasswordReset(email);
      if (result.ok) {
        setSent(true);
        setRemaining(60);
      } else setMessage(result.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="summary-card account-access-card"
      aria-label="Password reset request"
    >
      <form className="portal-form" onSubmit={submit}>
        <label htmlFor="reset-email">Email address</label>
        <input
          id="reset-email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          value={email}
          disabled={busy || remaining > 0}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="btn btn-primary" disabled={busy || remaining > 0}>
          {busy
            ? "Requesting link…"
            : remaining
              ? `Request again in ${remaining}s`
              : "Send reset link"}
        </button>
        {sent ? (
          <div className="callout" role="status">
            If an account uses that email, you will receive a reset link. Check
            your inbox and spam folder, and use the latest email.
          </div>
        ) : null}
        {message ? (
          <p className="form-error" role="alert">
            {message}
          </p>
        ) : null}
      </form>
    </section>
  );
}

export function UpdatePassword() {
  const { mode, hydrated, identity, recoveryStatus } = usePortal();
  return (
    <div className="portal-page account-access-page">
      <AccountIntro title="A fresh start for your account.">
        Choose a new password using your latest reset link.
      </AccountIntro>
      {mode === "demo" ? (
        <div className="summary-card">
          <h2>Demo accounts have no password</h2>
          <p>No account or password is changed in this preview.</p>
          <Link href="/account" className="btn btn-primary">
            Back to account
          </Link>
        </div>
      ) : !hydrated ? (
        <p className="muted">Checking reset link…</p>
      ) : identity && recoveryStatus === "complete" ? (
        <div className="summary-card" role="status">
          <h2>Password updated</h2>
          <p>Your new password is saved. You can return to your account.</p>
          <Link className="btn btn-primary" href="/account/settings">
            Continue to account
          </Link>
        </div>
      ) : identity && recoveryStatus === "ready" ? (
        <UpdatePasswordForm key={identity.id} />
      ) : (
        <div className="summary-card" role="alert">
          <h2>Open a fresh reset link</h2>
          <p>
            This page needs a valid password recovery session. The link may have
            expired or already been used. Request a new link and open the latest
            email.
          </p>
          <Link href="/account/forgot-password" className="btn btn-primary">
            Request a new reset link
          </Link>
          <p>
            <Link href="/account">Back to sign in</Link>
          </p>
        </div>
      )}
    </div>
  );
}

function UpdatePasswordForm() {
  const { identity, updateRecoveredPassword, signOut, error } = usePortal();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setMessage("");
    try {
      validateNewPassword(password, confirmation);
    } catch (error) {
      setMessage((error as Error).message);
      return;
    }
    setBusy(true);
    try {
      const result = await updateRecoveredPassword(password, confirmation);
      if (!result.ok) setMessage(result.message);
    } finally {
      setPassword("");
      setConfirmation("");
      setBusy(false);
    }
  }
  return (
    <section
      className="summary-card account-access-card"
      aria-label="Choose a new password"
    >
      <p className="muted">
        Updating the account for <strong>{identity?.email}</strong>.
      </p>
      <form className="portal-form" onSubmit={submit}>
        <label htmlFor="new-password">New password</label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          value={password}
          disabled={busy}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby="password-help"
        />
        <p id="password-help" className="muted">
          Use 12–128 characters. A long, unique password or passphrase works
          well.
        </p>
        <label htmlFor="confirm-password">Confirm new password</label>
        <input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          required
          maxLength={128}
          value={confirmation}
          disabled={busy}
          onChange={(e) => setConfirmation(e.target.value)}
        />
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Updating password…" : "Update password"}
        </button>
        {message || error ? (
          <p className="form-error" role="alert">
            {message || error}
          </p>
        ) : null}
        <button
          type="button"
          className="text-btn"
          disabled={busy}
          onClick={() => void signOut()}
        >
          Cancel and sign out
        </button>
      </form>
    </section>
  );
}
