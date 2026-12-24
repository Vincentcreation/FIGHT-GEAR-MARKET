"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { usePortal } from "@/context/PortalContext";
import { ConfirmationEmailForm, ConfirmationLinkNotice } from "@/components/EmailConfirmation";
import { validateNewPassword } from "@/lib/account-access";
import type {
  SupplierApplication,
  SupplierApplicationInput,
} from "@/lib/supplier-applications";

function ApplicationForm({
  application,
}: {
  application?: SupplierApplication;
}) {
  const { submitApplication, identity } = usePortal();
  const [fields, setFields] = useState<SupplierApplicationInput>({
    brandName: application?.brandName ?? "",
    tagline: application?.tagline ?? "",
    origin: application?.origin ?? "",
    description: application?.description ?? "",
    website: application?.website ?? "",
    accent: application?.accent ?? "#9A1C23",
    contactName: application?.contactName ?? "",
    contactEmail: application?.contactEmail ?? identity?.email ?? "",
    authorized: application?.authorized ?? false,
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    const saved = await submitApplication(fields, application?.revision);
    if (!saved)
      setMessage(
        "Your application could not be submitted. Check the message above and try again.",
      );
    setBusy(false);
  }
  return (
    <form
      className="portal-form"
      onSubmit={submit}
      data-testid="supplier-application-form"
    >
      <fieldset className="application-fields" disabled={busy}>
        <legend>Public brand profile</legend>
        <p className="muted">
          This information will appear on your brand page after approval.
        </p>
        <label>
          Brand name
          <input
            required
            maxLength={200}
            value={fields.brandName}
            onChange={(event) =>
              setFields({ ...fields, brandName: event.target.value })
            }
          />
        </label>
        <label>
          Tagline
          <input
            maxLength={200}
            value={fields.tagline}
            onChange={(event) =>
              setFields({ ...fields, tagline: event.target.value })
            }
          />
        </label>
        <label>
          Based in
          <input
            required
            maxLength={200}
            placeholder="City, country"
            value={fields.origin}
            onChange={(event) =>
              setFields({ ...fields, origin: event.target.value })
            }
          />
        </label>
        <div className="labeled-field">
          <label htmlFor="application-description">Brand description</label>
          <textarea
            id="application-description"
            required
            rows={5}
            maxLength={5000}
            placeholder="Tell us about your brand and the martial arts equipment or apparel you supply."
            value={fields.description}
            onChange={(event) =>
              setFields({ ...fields, description: event.target.value })
            }
          />
        </div>
        <label>
          Website (optional)
          <input
            type="url"
            maxLength={2048}
            placeholder="https://"
            value={fields.website}
            onChange={(event) =>
              setFields({ ...fields, website: event.target.value })
            }
          />
        </label>
        <label>
          Brand color
          <input
            type="color"
            value={fields.accent}
            onChange={(event) =>
              setFields({ ...fields, accent: event.target.value })
            }
          />
        </label>
      </fieldset>
      <fieldset className="application-fields" disabled={busy}>
        <legend>Private contact details</legend>
        <p className="muted">
          Only you and the marketplace team can see these details.
        </p>
        <label>
          Contact name
          <input
            required
            autoComplete="name"
            maxLength={200}
            value={fields.contactName}
            onChange={(event) =>
              setFields({ ...fields, contactName: event.target.value })
            }
          />
        </label>
        <label>
          Business email
          <input
            required
            type="email"
            autoComplete="email"
            maxLength={254}
            value={fields.contactEmail}
            onChange={(event) =>
              setFields({ ...fields, contactEmail: event.target.value })
            }
          />
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            required
            checked={fields.authorized}
            onChange={(event) =>
              setFields({ ...fields, authorized: event.target.checked })
            }
          />
          I am authorized to represent this brand.
        </label>
      </fieldset>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy
          ? "Submitting…"
          : application
            ? "Resubmit application"
            : "Submit application"}
      </button>
      {message ? (
        <p role="alert" className="form-error">
          {message}
        </p>
      ) : null}
    </form>
  );
}

function CreateSupplierAccount() {
  const { signUpWithPassword } = usePortal();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  async function signup(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    try {
      validateNewPassword(password, confirmation);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Check your password.");
      return;
    }
    setBusy(true);
    setMessage("");
    const result = await signUpWithPassword(email, password);
    if (result === "confirmation_required")
      setConfirmationRequired(true);
    if (result !== "error") {
      setPassword("");
      setConfirmation("");
    }
    setBusy(false);
  }
  if (confirmationRequired)
    return <ConfirmationEmailForm destination="sell" initialEmail={email} initiallySent
      onStartOver={() => { setConfirmationRequired(false); setEmail(""); }} />;
  return (
    <>
    <ConfirmationLinkNotice destination="sell" />
    <form className="portal-form" onSubmit={signup}>
      <h2>Create a supplier account</h2>
      <p>
        Create your account, confirm your email, then submit your brand for
        review.
      </p>
      <label>
        Email
        <input
          type="email"
          required
          autoComplete="email"
          maxLength={254}
          value={email}
          disabled={busy}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label>
        Password
        <input
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          value={password}
          disabled={busy}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <label>
        Confirm password
        <input
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          value={confirmation}
          disabled={busy}
          onChange={(event) => setConfirmation(event.target.value)}
        />
      </label>
      <p className="muted">Use 12–128 characters.</p>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? "Creating account…" : "Create account"}
      </button>
      {message ? (
        <p role="status" className="form-feedback">
          {message}
        </p>
      ) : null}
      <Link href="/portal">Already have an account? Sign in</Link>
    </form>
    </>
  );
}

export default function SellPage() {
  const {
    account,
    identity,
    signedIn,
    hydrated,
    applications,
    brands,
    mode,
    error,
    refresh,
    startDemoApplication,
    signOut,
  } = usePortal();
  const application = applications.find((item) => item.userId === identity?.id);
  const brand = brands.find((item) => item.id === account?.brandId);
  return (
    <div className="portal-page">
      <header className="page-intro">
        <p className="eyebrow">For Thailand-based martial arts brands</p>
        <h1>Sell on Fight Gear Market</h1>
        <p>
          Bring your Thailand-based brand to fighters in North America and
          beyond. Our launch model is direct shipping from Thailand. Tell us
          about your martial arts equipment and apparel so our team can review
          your application.
        </p>
        <p className="muted">
          Submitting an application does not publish a brand or product. Selling
          access follows marketplace approval.
        </p>
      </header>
      {error ? (
        <aside className="callout" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="text-btn"
            onClick={() => void refresh()}
          >
            Refresh application
          </button>
        </aside>
      ) : null}
      {!hydrated ? (
        <p className="muted">Loading application…</p>
      ) : account ? (
        <div className="callout">
          <h2>Your workspace is ready</h2>
          <p>You already have marketplace access.</p>
          <div className="action-row">
            <Link
              className="btn btn-primary"
              href={account.role === "admin" ? "/admin" : "/supplier"}
            >
              Open workspace
            </Link>
            {brand ? (
              <Link
                className="btn btn-secondary"
                href={`/brands/${brand.slug}`}
              >
                View brand profile
              </Link>
            ) : null}
          </div>
        </div>
      ) : !signedIn ? (
        mode === "demo" ? (
          <div className="callout">
            <h2>Try the supplier application</h2>
            <p>This demo keeps your application in this browser.</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={startDemoApplication}
            >
              Start application demo
            </button>
          </div>
        ) : (
          <CreateSupplierAccount />
        )
      ) : application?.status === "pending" ? (
        <div className="callout" data-testid="application-pending">
          <h2>Application under review</h2>
          <p>
            Your application for <strong>{application.brandName}</strong> is
            with the marketplace team.
          </p>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => void refresh()}
          >
            Check application status
          </button>
        </div>
      ) : application?.status === "approved" ? (
        <div className="callout">
          <h2>Application approved</h2>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => void refresh()}
          >
            Load supplier workspace
          </button>
        </div>
      ) : (
        <>
          {application?.status === "rejected" ? (
            <aside className="callout" data-testid="application-feedback">
              <h2>Please revise your application</h2>
              <p>{application.reviewNote}</p>
            </aside>
          ) : null}
          <ApplicationForm
            key={
              application ? `${application.id}:${application.revision}` : "new"
            }
            application={application}
          />
        </>
      )}
      {signedIn ? (
        <div className="action-row">
          <button
            className="text-btn"
            type="button"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
