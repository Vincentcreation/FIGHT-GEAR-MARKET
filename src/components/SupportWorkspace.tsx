"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useSupport } from "@/context/SupportContext";
import { usePortal } from "@/context/PortalContext";
import { useDelivery } from "@/context/DeliveryContext";
import { BuyerGate } from "./DeliveryWorkspace";
import { PortalGate } from "./PortalGate";
import { deliveryReference } from "@/lib/delivery";
import { formatUsd } from "@/lib/money";
import {
  SUPPORT_REASONS,
  SUPPORT_RESOLUTIONS,
  SUPPORT_STATUSES,
  supportIsActive,
  supportReference,
  type SupportCase,
  type SupportKind,
  type SupportReason,
  type SupportResolution,
} from "@/lib/support";

const DEMO_NOTE =
  "Demo support only. No refund, return label, replacement shipment or stock change is processed. Use fictional details and tracking references.";
function Feedback() {
  const { error, refresh } = useSupport();
  return error ? (
    <aside className="callout" role="alert">
      <p>{error}</p>
      <button className="btn btn-secondary" onClick={() => void refresh()}>
        Refresh support cases
      </button>
    </aside>
  ) : null;
}
function CaseItems({
  support,
}: {
  support: Pick<SupportCase, "items" | "kind">;
}) {
  return (
    <section className="summary-card support-items">
      <h2>
        {support.kind === "return" ? "Requested return items" : "Order items"}
      </h2>
      <ul className="delivery-items">
        {support.items.map((item) => (
          <li key={`${item.productId}:${item.variantId}`}>
            <div>
              <strong>{item.productName}</strong>
              <p className="muted">
                {item.variantLabel} · Qty {item.quantity} · SKU {item.sku}
              </p>
            </div>
            <strong>{formatUsd(item.lineTotalUsd)}</strong>
          </li>
        ))}
      </ul>
      <p className="muted">
        Original item values for reference. These amounts are not a refund
        calculation.
      </p>
    </section>
  );
}

export function NewSupportCase({ deliveryId }: { deliveryId: string }) {
  const router = useRouter();
  const { identity } = usePortal();
  const {
    requests,
    ready: deliveryReady,
    error: deliveryError,
    refresh: refreshDelivery,
  } = useDelivery();
  const { cases, ready, busy, error, create } = useSupport();
  const [kind, setKind] = useState<SupportKind>("issue");
  const [reason, setReason] = useState<SupportReason>("other");
  const [description, setDescription] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const id = useRef<string | null>(null);
  const order = requests.find(
    (order) => order.id === deliveryId && order.buyerId === identity?.id,
  );
  const active = cases.find(
    (entry) => entry.deliveryId === deliveryId && supportIsActive(entry),
  );
  const eligible =
    order && ["accepted", "shipped", "delivered"].includes(order.status);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!order || busy || active) return;
    id.current ??= crypto.randomUUID();
    const items =
      kind === "return"
        ? order.items
            .map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              quantity:
                quantities[JSON.stringify([item.productId, item.variantId])] ??
                item.quantity,
            }))
            .filter((item) => item.quantity > 0)
        : [];
    const created = await create({
      id: id.current,
      deliveryId,
      kind,
      reason,
      description,
      items,
    });
    if (created) router.replace(`/support/${created.id}`);
  }
  return (
    <BuyerGate>
      <div className="portal-page">
        <header className="page-intro">
          <p className="eyebrow">Order support · Demo</p>
          <h1>Let’s sort it out.</h1>
          <p>Describe the issue so your supplier can review it with you.</p>
        </header>
        <Feedback />
        {deliveryError ? (
          <aside className="callout" role="alert">
            <p>Could not load the demo order.</p>
            <button
              className="btn btn-secondary"
              onClick={() => void refreshDelivery()}
            >
              Refresh demo orders
            </button>
          </aside>
        ) : !ready || !deliveryReady ? (
          <p className="muted">Loading order and support cases…</p>
        ) : !eligible ? (
          <div className="empty-state">
            <h2>Demo order unavailable</h2>
            <p>
              Open one of your confirmed demo orders to request help. Returns
              start after the order is marked received.
            </p>
            <Link className="btn btn-primary" href="/requests">
              My requests
            </Link>
          </div>
        ) : active ? (
          <div className="empty-state">
            <h2>A case is already open</h2>
            <p>
              Keep the conversation together in the active case for this order.
            </p>
            <Link className="btn btn-primary" href={`/support/${active.id}`}>
              Continue existing case
            </Link>
          </div>
        ) : (
          <div className="delivery-grid">
            <form className="portal-form" onSubmit={submit}>
              <fieldset
                disabled={busy || Boolean(error)}
                className="support-fields"
              >
                <legend>How can we help?</legend>
                <label>
                  Case type
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as SupportKind)}
                  >
                    <option value="issue">Order issue or question</option>
                    <option
                      value="return"
                      disabled={order.status !== "delivered"}
                    >
                      Return request
                    </option>
                  </select>
                </label>
                {order.status !== "delivered" ? (
                  <p className="muted">
                    Return requests become available once this demo order is
                    marked received.
                  </p>
                ) : null}
                <label>
                  Reason
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value as SupportReason)}
                  >
                    {Object.entries(SUPPORT_REASONS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {kind === "return" ? (
                  <section className="support-quantities">
                    <h2>Choose return quantities</h2>
                    <p className="muted">
                      Use zero for an item you want to keep.
                    </p>
                    {order.items.map((item) => {
                      const key = JSON.stringify([
                        item.productId,
                        item.variantId,
                      ]);
                      return (
                        <label key={key}>
                          Return quantity: {item.productName} (
                          {item.variantLabel})
                          <input
                            type="number"
                            required
                            min={0}
                            max={item.quantity}
                            step={1}
                            value={quantities[key] ?? item.quantity}
                            onChange={(e) =>
                              setQuantities((previous) => ({
                                ...previous,
                                [key]: Number(e.target.value),
                              }))
                            }
                          />
                        </label>
                      );
                    })}
                  </section>
                ) : null}
                <label>
                  Describe the issue
                  <textarea
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={5}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Use sample information. Explain what happened and what help you need."
                  />
                </label>
                <button className="btn btn-primary" disabled={busy}>
                  {busy ? "Opening case…" : "Open demo support case"}
                </button>
              </fieldset>
              <p className="muted">
                A return request is reviewed manually. Opening a case does not
                approve a return or guarantee a refund.
              </p>
            </form>
            <aside className="summary-card">
              <h2>{deliveryReference(order.id)}</h2>
              <p>
                {order.items.length} gear variant
                {order.items.length === 1 ? "" : "s"} ·{" "}
                {formatUsd(order.itemsSubtotalUsd)} in original gear
              </p>
              <p className="muted">{DEMO_NOTE}</p>
              <Link href={`/requests/${order.id}`} className="text-btn">
                Back to demo order
              </Link>
            </aside>
          </div>
        )}
      </div>
    </BuyerGate>
  );
}

export function SupportList({
  view = "buyer",
}: {
  view?: "buyer" | "supplier" | "admin";
}) {
  const { identity, account, brands } = usePortal();
  const { cases, ready, busy, refresh } = useSupport();
  const [filter, setFilter] = useState(view === "buyer" ? "all" : "active");
  const rows = cases.filter(
    (entry) =>
      (view === "buyer"
        ? entry.buyerId === identity?.id
        : view === "supplier"
          ? entry.brandId === account?.brandId
          : true) &&
      (filter === "all" ||
        (supportIsActive(entry) &&
          (filter !== "escalated" || entry.escalated))),
  );
  const content = (
    <div className="portal-page">
      <header className="page-intro">
        <p className="eyebrow">
          {view === "buyer"
            ? "Buyer"
            : view === "supplier"
              ? "Supplier"
              : "Admin"}{" "}
          workspace · Demo
        </p>
        <h1>
          {view === "buyer"
            ? "My support cases"
            : view === "supplier"
              ? "Support inbox"
              : "Customer support"}
        </h1>
        <p>
          Keep order questions, return requests and resolutions in one
          conversation.
        </p>
      </header>
      <div className="support-toolbar">
        <label>
          Show cases
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All cases</option>
            <option value="active">Active cases</option>
            <option value="escalated">Active FGM review requests</option>
          </select>
        </label>
        <button
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          Refresh support cases
        </button>
        <Link
          className="btn btn-secondary"
          href={
            view === "buyer"
              ? "/requests"
              : view === "supplier"
                ? "/supplier"
                : "/admin"
          }
        >
          {view === "buyer" ? "My requests" : "Back to workspace"}
        </Link>
      </div>
      <Feedback />
      {!ready ? (
        <p className="muted delivery-note">Loading support cases…</p>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <h2>No cases to show</h2>
          <p>
            {view === "buyer"
              ? "Open a confirmed demo order in My requests to ask for help."
              : "Buyer cases for this workspace will appear here."}
          </p>
        </div>
      ) : (
        <ul className="delivery-list">
          {rows.map((entry) => (
            <li key={entry.id}>
              <div>
                <p className="eyebrow">{supportReference(entry.id)}</p>
                <h2>
                  {entry.kind === "return" ? "Return request" : "Order issue"} ·{" "}
                  {SUPPORT_REASONS[entry.reason]}
                </h2>
                <p className="muted">
                  {brands.find((b) => b.id === entry.brandId)?.name ??
                    "Supplier"}{" "}
                  · {deliveryReference(entry.deliveryId)}
                </p>
                <span className="status-pill">
                  {SUPPORT_STATUSES[entry.status]}
                </span>
                {entry.escalated ? (
                  <p className="support-escalation">FGM review requested</p>
                ) : null}
              </div>
              <Link className="btn btn-secondary" href={`/support/${entry.id}`}>
                View case
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="muted delivery-note">{DEMO_NOTE}</p>
    </div>
  );
  return view === "buyer" ? (
    <BuyerGate>{content}</BuyerGate>
  ) : (
    <PortalGate role={view}>{content}</PortalGate>
  );
}

function ReplyForm({
  support,
  staff,
}: {
  support: SupportCase;
  staff: boolean;
}) {
  const { advance, busy, error } = useSupport();
  const [message, setMessage] = useState("");
  const [action, setAction] = useState<"reply" | "request_info">("reply");
  const canRequest =
    staff &&
    ["open", "under_review", "waiting_on_buyer"].includes(support.status);
  const effectiveAction = canRequest ? action : "reply";
  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = await advance(support.id, support.revision, {
      action: effectiveAction,
      data: { message },
    });
    if (result) setMessage("");
  }
  return (
    <form className="portal-form" onSubmit={submit}>
      <h2>Continue the conversation</h2>
      <fieldset className="support-fields" disabled={busy || Boolean(error)}>
        {canRequest ? (
          <label>
            Reply action
            <select
              value={effectiveAction}
              onChange={(e) =>
                setAction(e.target.value as "reply" | "request_info")
              }
            >
              <option value="reply">Reply</option>
              <option value="request_info">Ask buyer for details</option>
            </select>
          </label>
        ) : null}
        <label>
          Your reply
          <textarea
            required
            minLength={effectiveAction === "request_info" ? 10 : 1}
            maxLength={2000}
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <button className="btn btn-primary">
          {effectiveAction === "request_info"
            ? "Request buyer details"
            : "Post demo reply"}
        </button>
      </fieldset>
    </form>
  );
}

function AuthorizeForm({ support }: { support: SupportCase }) {
  const { advance, busy, error } = useSupport();
  const [message, setMessage] = useState("");
  const [shipping, setShipping] = useState<"supplier" | "buyer">("supplier");
  return (
    <details className="support-disclosure">
      <summary>Authorize a demo return</summary>
      <form
        className="portal-form"
        onSubmit={(e) => {
          e.preventDefault();
          void advance(support.id, support.revision, {
            action: "authorize_return",
            data: { message, shipping },
          });
        }}
      >
        <fieldset className="support-fields" disabled={busy || Boolean(error)}>
          <p>
            Describe a fictional return process. Do not enter a real return
            address or purchase a label.
          </p>
          <label>
            Demo return instructions
            <textarea
              required
              minLength={10}
              maxLength={2000}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <label>
            Demo return shipping paid by
            <select
              value={shipping}
              onChange={(e) =>
                setShipping(e.target.value as "buyer" | "supplier")
              }
            >
              <option value="supplier">Supplier</option>
              <option value="buyer">Buyer</option>
            </select>
          </label>
          <button className="btn btn-secondary">Authorize demo return</button>
        </fieldset>
      </form>
    </details>
  );
}
function ResolveForm({ support }: { support: SupportCase }) {
  const { advance, busy, error } = useSupport();
  const [message, setMessage] = useState("");
  const [resolution, setResolution] =
    useState<SupportResolution>("information");
  return (
    <details className="support-disclosure">
      <summary>Resolve this case</summary>
      <form
        className="portal-form"
        onSubmit={(e) => {
          e.preventDefault();
          void advance(support.id, support.revision, {
            action: "resolve",
            data: { message, resolution },
          });
        }}
      >
        <fieldset className="support-fields" disabled={busy || Boolean(error)}>
          <label>
            Demo outcome
            <select
              value={resolution}
              onChange={(e) =>
                setResolution(e.target.value as SupportResolution)
              }
            >
              {Object.entries(SUPPORT_RESOLUTIONS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Resolution explanation
            <textarea
              required
              minLength={10}
              maxLength={2000}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <p className="muted">
            This records a demo decision and closes the case. No money,
            replacement or stock movement is processed.
          </p>
          <button className="btn btn-secondary">Resolve demo case</button>
        </fieldset>
      </form>
    </details>
  );
}
function ReturnTrackingForm({ support }: { support: SupportCase }) {
  const { advance, busy, error } = useSupport();
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTracking] = useState("");
  return (
    <form
      className="portal-form"
      onSubmit={(e) => {
        e.preventDefault();
        void advance(support.id, support.revision, {
          action: "record_return",
          data: { carrier, trackingNumber },
        });
      }}
    >
      <h2>Record a demo return</h2>
      <p>
        Use a fictional reference. This does not book a parcel or contact a
        carrier.
      </p>
      <fieldset className="support-fields" disabled={busy || Boolean(error)}>
        <label>
          Demo return carrier
          <input
            required
            maxLength={100}
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
          />
        </label>
        <label>
          Demo return tracking reference
          <input
            required
            maxLength={100}
            value={trackingNumber}
            onChange={(e) => setTracking(e.target.value)}
          />
        </label>
        <button className="btn btn-primary">Record demo return</button>
      </fieldset>
    </form>
  );
}
function BuyerOptions({ support }: { support: SupportCase }) {
  const { advance, busy, error } = useSupport();
  const [message, setMessage] = useState("");
  return (
    <>
      {!support.escalated ? (
        <details className="support-disclosure">
          <summary>Ask FGM to review</summary>
          <form
            className="portal-form"
            onSubmit={(e) => {
              e.preventDefault();
              void advance(support.id, support.revision, {
                action: "escalate",
                data: { message },
              });
            }}
          >
            <fieldset
              className="support-fields"
              disabled={busy || Boolean(error)}
            >
              <label>
                Why do you need an FGM review?
                <textarea
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              <p className="muted">
                Adds this demo case to the team’s review queue. No email
                notification is sent.
              </p>
              <button className="btn btn-secondary">Request FGM review</button>
            </fieldset>
          </form>
        </details>
      ) : null}
      {support.status !== "return_in_transit" ? (
        <details className="support-disclosure">
          <summary>Withdraw this case</summary>
          <p>
            This closes the case. You can open a new one from the demo order if
            you need further help.
          </p>
          <button
            className="btn btn-secondary"
            disabled={busy || Boolean(error)}
            onClick={() =>
              void advance(support.id, support.revision, { action: "withdraw" })
            }
          >
            Confirm withdrawal
          </button>
        </details>
      ) : null}
    </>
  );
}

export function SupportDetail({ id }: { id: string }) {
  const { cases, ready, refresh } = useSupport();
  const { identity, account, brands } = usePortal();
  const support = cases.find((entry) => entry.id === id);
  const buyer = support?.buyerId === identity?.id;
  const staff =
    account?.role === "admin" ||
    (account?.role === "supplier" && account.brandId === support?.brandId);
  const back =
    account?.role === "admin"
      ? "/admin/support"
      : staff
        ? "/supplier/support"
        : "/support";
  return (
    <BuyerGate>
      <div className="portal-page">
        <Link className="text-btn" href={back}>
          Back to support cases
        </Link>
        <Feedback />
        {!ready ? (
          <p className="muted delivery-note">Loading support case…</p>
        ) : !support ? (
          <div className="empty-state">
            <h1>Support case unavailable</h1>
            <p>This case could not be found for your account.</p>
            <button
              className="btn btn-secondary"
              onClick={() => void refresh()}
            >
              Refresh support cases
            </button>
          </div>
        ) : (
          <>
            <header className="page-intro delivery-note">
              <p className="eyebrow">{supportReference(support.id)} · Demo</p>
              <h1>
                {support.kind === "return" ? "Return request" : "Order support"}
              </h1>
              <p>
                {SUPPORT_REASONS[support.reason]} ·{" "}
                {brands.find((brand) => brand.id === support.brandId)?.name ??
                  "Supplier"}
              </p>
              <span className="status-pill" role="status">
                {SUPPORT_STATUSES[support.status]}
              </span>
              {support.escalated ? (
                <p className="support-escalation">FGM review requested</p>
              ) : null}
            </header>
            <aside className="callout">{DEMO_NOTE}</aside>
            <div className="delivery-grid">
              <div>
                <section className="summary-card">
                  <h2>Conversation</h2>
                  <ol className="support-conversation">
                    {support.history.map((entry, index) => (
                      <li
                        key={index}
                        className={`support-message support-message--${entry.author}`}
                      >
                        <div className="support-message__meta">
                          <strong>
                            {entry.author === "admin"
                              ? "FGM team"
                              : entry.author === "supplier"
                                ? "Supplier"
                                : "Buyer"}
                          </strong>
                          <time dateTime={entry.at}>
                            {new Date(entry.at).toLocaleString("en-CA", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </time>
                        </div>
                        <p className="delivery-copy">{entry.body}</p>
                      </li>
                    ))}
                  </ol>
                  {supportIsActive(support) ? (
                    <ReplyForm support={support} staff={staff} />
                  ) : (
                    <p className="muted">
                      This conversation is closed. If you need further help,
                      open a new case from the demo order.
                    </p>
                  )}
                </section>
                {buyer && support.status === "return_authorized" ? (
                  <section className="summary-card delivery-note">
                    <ReturnTrackingForm support={support} />
                  </section>
                ) : null}
              </div>
              <aside>
                <CaseItems support={support} />
                <section className="summary-card delivery-note">
                  <h2>Case details</h2>
                  <p>
                    <Link
                      className="text-btn"
                      href={`/requests/${support.deliveryId}`}
                    >
                      View {deliveryReference(support.deliveryId)}
                    </Link>
                  </p>
                  {support.returnInstructions ? (
                    <>
                      <h3>Demo return instructions</h3>
                      <p className="delivery-copy">
                        {support.returnInstructions}
                      </p>
                      <p>
                        Demo return shipping:{" "}
                        {support.returnShipping === "supplier"
                          ? "Supplier pays"
                          : "Buyer pays"}
                        .
                      </p>
                    </>
                  ) : null}
                  {support.returnTracking ? (
                    <>
                      <h3>Demo return tracking</h3>
                      <p>{support.returnCarrier}</p>
                      <p className="delivery-tracking">
                        {support.returnTracking}
                      </p>
                      <p className="muted">
                        Recorded reference only. Carrier tracking is not
                        connected.
                      </p>
                    </>
                  ) : null}
                  {support.resolution ? (
                    <>
                      <h3>Recorded outcome</h3>
                      <p>
                        <strong>
                          {SUPPORT_RESOLUTIONS[support.resolution]}
                        </strong>
                      </p>
                      <p className="muted">
                        Demo decision only. No refund or replacement has been
                        processed.
                      </p>
                    </>
                  ) : null}
                  {staff && supportIsActive(support) ? (
                    <>
                      {support.kind === "return" &&
                      ["open", "under_review", "waiting_on_buyer"].includes(
                        support.status,
                      ) ? (
                        <AuthorizeForm support={support} />
                      ) : null}
                      <ResolveForm support={support} />
                    </>
                  ) : null}
                  {buyer && supportIsActive(support) ? (
                    <BuyerOptions support={support} />
                  ) : null}
                </section>
              </aside>
            </div>
          </>
        )}
      </div>
    </BuyerGate>
  );
}
