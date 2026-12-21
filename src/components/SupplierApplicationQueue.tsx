"use client";

import { useState } from "react";
import { usePortal } from "@/context/PortalContext";
import type { SupplierApplication } from "@/lib/supplier-applications";

function ApplicationReview({
  application,
}: {
  application: SupplierApplication;
}) {
  const { reviewApplication } = usePortal();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function decide(decision: "approved" | "rejected") {
    if (busy) return;
    if (decision === "rejected" && !note.trim()) {
      setMessage("Explain what the applicant needs to revise.");
      return;
    }
    setBusy(true);
    setMessage("");
    const saved = await reviewApplication(
      application.id,
      application.revision,
      decision,
      note,
    );
    if (!saved)
      setMessage(
        "Could not review this application. Check the message above and refresh its status.",
      );
    setBusy(false);
  }
  return (
    <article className="portal-form" data-testid="application-review">
      <h3>{application.brandName}</h3>
      <p>{application.tagline}</p>
      <p>{application.origin}</p>
      <p>{application.description}</p>
      {application.website ? (
        <a href={application.website} target="_blank" rel="noopener noreferrer">
          View applicant website
        </a>
      ) : null}
      <p className="muted">
        Private contact: {application.contactName} · {application.contactEmail}
      </p>
      <p className="muted">
        The applicant confirms they are authorized to represent this brand.
        Review their identity and brand before approval.
      </p>
      <label>
        Review note
        <textarea
          rows={3}
          maxLength={2000}
          value={note}
          disabled={busy}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <div className="action-row">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => void decide("approved")}
        >
          Approve supplier
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void decide("rejected")}
        >
          Request changes
        </button>
      </div>
      {message ? (
        <p className="form-error" role="alert">
          {message}
        </p>
      ) : null}
    </article>
  );
}

export function SupplierApplicationQueue() {
  const { applications } = usePortal();
  const pending = applications.filter(
    (application) => application.status === "pending",
  );
  const reviewed = applications.filter(
    (application) => application.status !== "pending",
  );
  return (
    <section
      className="section"
      id="supplier-applications"
      aria-labelledby="supplier-applications-title"
    >
      <h2 id="supplier-applications-title">Supplier applications</h2>
      <p className="muted">
        Approval creates the public brand profile and grants supplier access
        together.
      </p>
      <div className="application-queue">
        {pending.length ? (
          pending.map((application) => (
            <ApplicationReview
              key={`${application.id}:${application.revision}`}
              application={application}
            />
          ))
        ) : (
          <p className="muted">No supplier applications waiting for review.</p>
        )}
      </div>
      {reviewed.length ? (
        <details className="review-details">
          <summary>Reviewed applications</summary>
          {reviewed.map((application) => (
            <p key={application.id}>
              {application.brandName} · {application.status}
            </p>
          ))}
        </details>
      ) : null}
    </section>
  );
}
