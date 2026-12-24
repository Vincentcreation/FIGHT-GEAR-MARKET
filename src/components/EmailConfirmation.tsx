"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePortal } from "@/context/PortalContext";
import type { SignupDestination } from "@/lib/account-access";

export function ConfirmationLinkNotice({
  destination,
}: {
  destination: SignupDestination;
}) {
  const { confirmationLinkInvalid } = usePortal();
  if (!confirmationLinkInvalid) return null;
  return (
    <aside className="callout" role="alert">
      <p>
        This confirmation link has expired or could not be used. Request a fresh
        email, or sign in if you already confirmed your account.
      </p>
      <Link href={`/account/confirm-email?for=${destination}`}>
        Request a confirmation email
      </Link>
    </aside>
  );
}

export function ConfirmationEmailForm({
  destination,
  initialEmail = "",
  initiallySent = false,
  onSignIn,
  onStartOver,
}: {
  destination: SignupDestination;
  initialEmail?: string;
  initiallySent?: boolean;
  onSignIn?: () => void;
  onStartOver?: () => void;
}) {
  const { resendConfirmation } = usePortal();
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [availableAt, setAvailableAt] = useState(
    () => initiallySent ? Date.now() + 60_000 : 0,
  );
  const [remaining, setRemaining] = useState(initiallySent ? 60 : 0);
  const [message, setMessage] = useState(
    initiallySent
      ? "Check your email to confirm your account, then return here and sign in."
      : "",
  );
  const [error, setError] = useState("");

  useEffect(() => {
    if (!availableAt) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((availableAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [availableAt]);

  async function resend(event: FormEvent) {
    event.preventDefault();
    if (pending.current || remaining > 0) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await resendConfirmation(email, destination);
      if (result.ok) {
        setMessage(
          "If this account needs confirmation, we’ve requested a new email. Already confirmed? You can sign in.",
        );
        setAvailableAt(Date.now() + 60_000);
        setRemaining(60);
      } else setError(result.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <form
      className="portal-form"
      onSubmit={resend}
      data-testid="confirmation-email-form"
    >
      <h2>Confirm your email</h2>
      <p>Check your spam folder and use the most recent confirmation link.</p>
      {destination === "sell" ? (
        <p>Confirming your email does not approve your supplier application.</p>
      ) : null}
      <label>
        Confirmation email
        <input
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          disabled={busy}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <button type="submit" className="btn btn-secondary"
        disabled={busy || remaining > 0}>
        {busy
          ? "Requesting email…"
          : remaining > 0
            ? `Resend available in ${remaining}s`
            : "Resend confirmation email"}
      </button>
      {message ? <p className="form-feedback" role="status">{message}</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {onSignIn ? (
        <button type="button" className="text-btn" onClick={onSignIn}>
          Back to sign in
        </button>
      ) : (
        <Link href={destination === "account" ? "/account" : "/portal"}>
          Back to sign in
        </Link>
      )}
      {onStartOver ? (
        <button type="button" className="text-btn" onClick={onStartOver}>
          Use a different email to create an account
        </button>
      ) : (
        <Link href={destination === "account" ? "/account" : "/sell"}>
          Create an account
        </Link>
      )}
    </form>
  );
}

export function ConfirmEmail({ destination }: { destination: SignupDestination }) {
  const { mode, hydrated, identity } = usePortal();
  return (
    <div className="portal-page">
      <header className="page-intro">
        <p className="eyebrow">Account access</p>
        <h1>Check your inbox.</h1>
        <p>Finish confirming your Fight Gear Market account.</p>
      </header>
      <ConfirmationLinkNotice destination={destination} />
      {!hydrated ? <p className="muted">Loading account…</p> : mode === "demo" ? (
        <aside className="callout">
          <p>Email confirmation is available with connected accounts. This local demo does not send emails.</p>
          <Link href="/account">Back to the buyer demo</Link>
        </aside>
      ) : identity ? (
        <aside className="callout">
          <p>You are already signed in. Continue to your account.</p>
          <Link href={destination === "account" ? "/account" : "/sell"}>Continue</Link>
        </aside>
      ) : <ConfirmationEmailForm destination={destination} />}
    </div>
  );
}
