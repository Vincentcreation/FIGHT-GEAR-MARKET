"use client";
import Link from "next/link";
import { usePortal } from "@/context/PortalContext";
import { useSupport } from "@/context/SupportContext";
import type { DeliveryRequest } from "@/lib/delivery";
import {
  SUPPORT_STATUSES,
  supportIsActive,
  supportReference,
} from "@/lib/support";

export function OrderSupport({ order }: { order: DeliveryRequest }) {
  const { identity } = usePortal();
  const { cases, ready, error, refresh } = useSupport();
  const related = cases.filter((entry) => entry.deliveryId === order.id);
  const eligible = ["accepted", "shipped", "delivered"].includes(order.status);
  if (!eligible && related.length === 0) return null;
  return (
    <section className="summary-card delivery-note">
      <h2>Help with this demo order</h2>
      <p>
        Ask about an issue, or request a return after marking the order
        received.
      </p>
      {error ? (
        <p role="alert">
          Case details could not be loaded.{" "}
          <button className="text-btn" onClick={() => void refresh()}>
            Refresh support cases
          </button>
        </p>
      ) : !ready ? (
        <p className="muted">Loading support cases…</p>
      ) : (
        <>
          <ul className="support-related">
            {related.map((entry) => (
              <li key={entry.id}>
                <Link href={`/support/${entry.id}`}>
                  {supportReference(entry.id)}
                </Link>{" "}
                · {SUPPORT_STATUSES[entry.status]}
              </li>
            ))}
          </ul>
          {identity?.id === order.buyerId &&
          eligible &&
          !related.some(supportIsActive) ? (
            <Link
              className="btn btn-secondary"
              href={`/support/new?order=${order.id}`}
            >
              Get help / request a return
            </Link>
          ) : null}
          {related.some(supportIsActive) ? (
            <p className="muted">Continue the active case for this order.</p>
          ) : null}
        </>
      )}
      <p className="muted">
        Demo support only. No return label, refund or replacement is issued.
      </p>
    </section>
  );
}
