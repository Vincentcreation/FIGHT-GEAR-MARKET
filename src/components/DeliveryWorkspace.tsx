"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { usePortal } from "@/context/PortalContext";
import { useMarketplace } from "@/context/MarketplaceContext";
import { useDelivery } from "@/context/DeliveryContext";
import { PortalGate } from "./PortalGate";
import { OrderSupport } from "./OrderSupport";
import { ConfirmationEmailForm, ConfirmationLinkNotice } from "./EmailConfirmation";
import { validateNewPassword } from "@/lib/account-access";
import {
  DELIVERY_LABELS,
  deliveryReference,
  quoteExpired,
  type DeliveryCommand,
  type DeliveryQuote,
  type DeliveryRequest,
} from "@/lib/delivery";
import { calcCommission, formatUsd, rateLabel } from "@/lib/money";

function accountLink(brandId?: string) {
  return brandId ? `/account?brand=${encodeURIComponent(brandId)}` : "/account";
}

export function BuyerGate({
  children,
  brandId,
}: {
  children: ReactNode;
  brandId?: string;
}) {
  const { hydrated, identity } = usePortal();
  if (!hydrated) return <p className="muted">Loading account…</p>;
  if (!identity)
    return (
      <div className="empty-state">
        <h1>Your private requests</h1>
        <p>Sign in to request a shipping quote and track your demo orders.</p>
        <Link href={accountLink(brandId)} className="btn btn-primary">
          Continue to buyer account
        </Link>
      </div>
    );
  return children;
}

export function BuyerAccount({ brandId }: { brandId?: string }) {
  const router = useRouter();
  const {
    mode,
    hydrated,
    identity,
    error,
    startBuyerDemo,
    signInWithPassword,
    signUpWithPassword,
    signOut,
  } = usePortal();
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const destination = brandId
    ? `/requests/new?brand=${encodeURIComponent(brandId)}`
    : "/requests";
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setPasswordError("");
    if (creating) {
      try {
        validateNewPassword(password, passwordConfirmation);
      } catch (error) {
        setPasswordError(
          error instanceof Error ? error.message : "Check your password.",
        );
        return;
      }
    }
    setBusy(true);
    setConfirmation(false);
    try {
      if (creating) {
        const result = await signUpWithPassword(email, password, "account");
        if (result === "confirmation_required") {
          setConfirmation(true);
          setPassword("");
          setPasswordConfirmation("");
        }
        if (result === "signed_in") router.push(destination);
      } else if (await signInWithPassword(email, password))
        router.push(destination);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="portal-page">
      <header className="page-intro">
        <p className="eyebrow">Buyer workspace</p>
        <h1>Your gear. Your requests.</h1>
        <p>
          Keep shipping quotes and demo order updates together in your account.
        </p>
      </header>
      <ConfirmationLinkNotice destination="account" />
      {!hydrated ? (
        <p className="muted">Loading account…</p>
      ) : identity ? (
        <div className="summary-card">
          <p>Signed in as {identity.email}.</p>
          <div className="action-row">
            <Link className="btn btn-primary" href={destination}>
              Continue to requests
            </Link>
            <Link className="btn btn-secondary" href="/account/settings">
              Account settings
            </Link>
            <button
              className="btn btn-secondary"
              onClick={() => void signOut()}
            >
              Sign out
            </button>
          </div>
        </div>
      ) : mode === "demo" ? (
        <div className="summary-card">
          <h2>Try the buyer demo</h2>
          <p>
            This browser stores sample requests locally. Use fictional details;
            demo account switching is for testing, and does not provide real
            privacy.
          </p>
          <button
            className="btn btn-primary"
            onClick={() => {
              startBuyerDemo();
              router.push(destination);
            }}
          >
            Use buyer demo
          </button>
        </div>
      ) : confirmation ? (
        <ConfirmationEmailForm
          destination="account"
          initialEmail={email}
          initiallySent
          onSignIn={() => {
            setConfirmation(false);
            setCreating(false);
          }}
          onStartOver={() => {
            setConfirmation(false);
            setCreating(true);
            setEmail("");
          }}
        />
      ) : (
        <form className="portal-form" onSubmit={submit}>
          <h2>{creating ? "Create a buyer account" : "Buyer sign-in"}</h2>
          <label>
            Email
            <input
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              disabled={busy}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={creating ? "new-password" : "current-password"}
              minLength={creating ? 12 : undefined}
              maxLength={creating ? 128 : undefined}
              required
              value={password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {creating ? (
            <>
              <label>
                Confirm password
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={128}
                  value={passwordConfirmation}
                  disabled={busy}
                  onChange={(event) => setPasswordConfirmation(event.target.value)}
                />
              </label>
              <p className="muted">Use 12–128 characters.</p>
            </>
          ) : null}
          <button className="btn btn-primary" disabled={busy}>
            {busy
              ? "Please wait…"
              : creating
                ? "Create buyer account"
                : "Sign in as buyer"}
          </button>
          {!creating ? (
            <>
              <Link href="/account/forgot-password">Forgot your password?</Link>
              <Link href="/account/confirm-email?for=account">
                Need a confirmation email?
              </Link>
            </>
          ) : null}
          <button
            type="button"
            className="text-btn"
            disabled={busy}
            onClick={() => {
              setCreating(!creating);
              setConfirmation(false);
              setPassword("");
              setPasswordConfirmation("");
              setPasswordError("");
            }}
          >
            {creating
              ? "Already have an account? Sign in"
              : "New here? Create an account"}
          </button>
        </form>
      )}
      {passwordError ? <p className="form-error" role="alert">{passwordError}</p> : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="muted delivery-note">
        Quotes and tracking are simulated. No payment or real shipment is
        created.
      </p>
    </div>
  );
}

function DeliveryFeedback() {
  const { error, refresh } = useDelivery();
  return error ? (
    <aside className="callout" role="alert">
      <p>{error}</p>
      <button className="btn btn-secondary" onClick={() => void refresh()}>
        Refresh requests
      </button>
    </aside>
  ) : null;
}

function ItemSummary({
  request,
}: {
  request: {
    items: Omit<DeliveryRequest["items"][number], "sku">[];
    itemsSubtotalUsd: number;
  };
}) {
  return (
    <>
      <ul className="delivery-items">
        {request.items.map((item) => (
          <li key={`${item.productId}:${item.variantId}`}>
            <div>
              <strong>{item.productName}</strong>
              <p className="muted">
                {item.variantLabel} · Qty {item.quantity} ·{" "}
                {formatUsd(item.unitPriceUsd)} each
              </p>
            </div>
            <strong>{formatUsd(item.lineTotalUsd)}</strong>
          </li>
        ))}
      </ul>
      <dl className="money-grid">
        <div>
          <dt>Items subtotal</dt>
          <dd>{formatUsd(request.itemsSubtotalUsd)}</dd>
        </div>
      </dl>
    </>
  );
}

export function NewDeliveryRequest({ brandId }: { brandId: string }) {
  const router = useRouter();
  const { brandGroups, commissionRate, hydrated } = useMarketplace();
  const { create, busy } = useDelivery();
  const [buyerName, setBuyerName] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const requestId = useRef<string | null>(null);
  const group = brandGroups.find((group) => group.brandId === brandId);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!group || busy) return;
    requestId.current ??= crypto.randomUUID();
    const created = await create({
      id: requestId.current,
      brandId,
      buyerName,
      country,
      city,
      postalCode,
      commissionRate,
      items: group.items.map(({ productId, variantId, quantity }) => ({
        productId,
        variantId,
        quantity,
      })),
    });
    if (created) router.replace(`/requests/${created.id}`);
  }
  if (!hydrated) return <p className="muted">Loading cart…</p>;
  return (
    <BuyerGate brandId={brandId}>
      <div className="portal-page">
        <header className="page-intro">
          <p className="eyebrow">Delivery quote · Demo</p>
          <h1>Where will you train?</h1>
          <p>
            Ask this brand for a shipping estimate before confirming your demo
            order.
          </p>
        </header>
        <DeliveryFeedback />
        {!group ? (
          <div className="empty-state">
            <h2>No items for this brand</h2>
            <p>Add gear to your cart to request a quote.</p>
            <Link className="btn btn-primary" href="/catalog">
              Browse catalog
            </Link>
          </div>
        ) : (
          <div className="delivery-grid">
            <form className="portal-form" onSubmit={submit}>
              <h2>Destination</h2>
              <p className="muted">
                Use sample details for this demo. A full street address is not
                collected.
              </p>
              <label>
                Buyer name
                <input
                  required
                  maxLength={100}
                  autoComplete="off"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                />
              </label>
              <label>
                Country
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="off"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              </label>
              <label>
                City
                <input
                  required
                  maxLength={100}
                  autoComplete="off"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </label>
              <label>
                Postal code (optional)
                <input
                  maxLength={20}
                  autoComplete="off"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                />
              </label>
              <button className="btn btn-primary" disabled={busy}>
                {busy ? "Creating request…" : "Request demo shipping quote"}
              </button>
              <p className="muted">
                This saves a price snapshot. Stock is not reserved, your cart
                stays as it is, and no payment is taken.
              </p>
            </form>
            <aside className="summary-card">
              <h2>{group.brandName}</h2>
              <ItemSummary
                request={{
                  items: group.items,
                  itemsSubtotalUsd: group.subtotalUsd,
                }}
              />
              <p className="muted">
                Shipping and any import charges will be shown separately in the
                supplier’s quote.
              </p>
              <Link href="/cart" className="text-btn">
                Back to cart
              </Link>
            </aside>
          </div>
        )}
      </div>
    </BuyerGate>
  );
}

export function DeliveryList({
  view = "buyer",
}: {
  view?: "buyer" | "supplier" | "admin";
}) {
  const { requests, ready, busy, refresh } = useDelivery();
  const { identity, account, brands } = usePortal();
  const rows = requests.filter((request) =>
    view === "buyer"
      ? request.buyerId === identity?.id
      : view === "supplier"
        ? request.brandId === account?.brandId
        : true,
  );
  const content = (
    <div className="portal-page">
      <header className="page-intro">
        <p className="eyebrow">
          {view === "buyer"
            ? "Buyer workspace"
            : view === "supplier"
              ? "Supplier workspace"
              : "Admin workspace"}{" "}
          · Demo
        </p>
        <h1>
          {view === "buyer"
            ? "My requests"
            : view === "supplier"
              ? "Shipping requests"
              : "Delivery oversight"}
        </h1>
        <p>
          {view === "buyer"
            ? "Review quotes, confirm demo orders and follow their progress."
            : view === "supplier"
              ? "Quote delivery for your brand, then record demo shipment updates."
              : "Read-only overview of simulated delivery requests across brands."}
        </p>
      </header>
      <div className="action-row">
        <button
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          Refresh requests
        </button>
        <Link
          href={
            view === "buyer"
              ? "/cart"
              : view === "supplier"
                ? "/supplier"
                : "/admin"
          }
          className="btn btn-secondary"
        >
          {view === "buyer" ? "Open cart" : "Back to workspace"}
        </Link>
        {view === "buyer" ? (
          <Link href="/account" className="text-btn">
            Your account
          </Link>
        ) : null}
      </div>
      <DeliveryFeedback />
      {!ready ? (
        <p className="muted delivery-note">Loading requests…</p>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <h2>No requests yet</h2>
          <p>
            {view === "buyer"
              ? "Choose gear in the catalog, then request a quote from your cart."
              : "New requests will appear here after a buyer submits one."}
          </p>
          {view === "buyer" ? (
            <Link href="/catalog" className="btn btn-primary">
              Browse catalog
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="delivery-list">
          {rows.map((request) => (
            <li key={request.id}>
              <div>
                <p className="eyebrow">{deliveryReference(request.id)}</p>
                <h2>
                  {brands.find((b) => b.id === request.brandId)?.name ??
                    "Supplier"}
                </h2>
                <p className="muted">
                  {request.city}, {request.country} ·{" "}
                  {formatUsd(request.itemsSubtotalUsd)} in gear
                </p>
                <span className="status-pill">
                  {DELIVERY_LABELS[request.status]}
                </span>
              </div>
              <Link
                href={`/requests/${request.id}`}
                className="btn btn-secondary"
              >
                View request
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="muted delivery-note">
        Demonstration only. No payment, reserved stock or real shipment.
      </p>
    </div>
  );
  return view === "buyer" ? (
    <BuyerGate>{content}</BuyerGate>
  ) : (
    <PortalGate role={view}>{content}</PortalGate>
  );
}

function QuoteForm({ request }: { request: DeliveryRequest }) {
  const { advance, busy } = useDelivery();
  const [shipping, setShipping] = useState(String(request.shippingUsd ?? ""));
  const [carrier, setCarrier] = useState(request.carrier);
  const [min, setMin] = useState(String(request.etaMinDays ?? 5));
  const [max, setMax] = useState(String(request.etaMaxDays ?? 10));
  const [valid, setValid] = useState(String(request.validDays || 7));
  const [duties, setDuties] = useState(request.dutiesNote);
  const [note, setNote] = useState(request.note);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const data: DeliveryQuote = {
      shippingUsd: Number(shipping),
      carrier,
      etaMinDays: Number(min),
      etaMaxDays: Number(max),
      validDays: Number(valid),
      dutiesNote: duties,
      note,
    };
    await advance(request.id, request.revision, { action: "quote", data });
  }
  return (
    <form className="portal-form" onSubmit={submit}>
      <h2>
        {request.status === "quoted"
          ? "Update shipping quote"
          : "Prepare shipping quote"}
      </h2>
      <label>
        Shipping price (USD)
        <input
          type="number"
          required
          min="0"
          max="10000"
          step="0.01"
          value={shipping}
          onChange={(e) => setShipping(e.target.value)}
        />
      </label>
      <label>
        Carrier / service
        <input
          required
          maxLength={100}
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
        />
      </label>
      <div className="buyer-fields">
        <label>
          Minimum business days
          <input
            type="number"
            required
            min="1"
            max="120"
            step="1"
            value={min}
            onChange={(e) => setMin(e.target.value)}
          />
        </label>
        <label>
          Maximum business days
          <input
            type="number"
            required
            min={min || 1}
            max="120"
            step="1"
            value={max}
            onChange={(e) => setMax(e.target.value)}
          />
        </label>
      </div>
      <label>
        Quote valid for (days)
        <input
          type="number"
          required
          min="1"
          max="30"
          step="1"
          value={valid}
          onChange={(e) => setValid(e.target.value)}
        />
      </label>
      <label>
        Import charges / duties note
        <textarea
          required
          maxLength={1000}
          value={duties}
          onChange={(e) => setDuties(e.target.value)}
          placeholder="Explain which charges are included or remain payable by the buyer."
        />
      </label>
      <label>
        Supplier note (optional)
        <textarea
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Saving…" : "Save demo quote"}
      </button>
    </form>
  );
}

function DeclineForm({ request }: { request: DeliveryRequest }) {
  const { advance, busy } = useDelivery();
  const [note, setNote] = useState("");
  return (
    <details className="delivery-decline">
      <summary>Unable to fulfil this request?</summary>
      <form
        className="portal-form"
        onSubmit={(e) => {
          e.preventDefault();
          void advance(request.id, request.revision, {
            action: "decline",
            data: { note },
          });
        }}
      >
        <label>
          Decline reason
          <textarea
            required
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <button className="btn btn-secondary" disabled={busy}>
          Decline request
        </button>
      </form>
    </details>
  );
}

function TrackingForm({ request }: { request: DeliveryRequest }) {
  const { advance, busy } = useDelivery();
  const [carrier, setCarrier] = useState(request.carrier);
  const [trackingNumber, setTracking] = useState("");
  return (
    <form
      className="portal-form"
      onSubmit={(e) => {
        e.preventDefault();
        void advance(request.id, request.revision, {
          action: "ship",
          data: { carrier, trackingNumber },
        });
      }}
    >
      <h2>Record demo shipment</h2>
      <p className="muted">
        Use a fictional tracking reference. This does not book or send a parcel.
      </p>
      <label>
        Tracking carrier
        <input
          required
          maxLength={100}
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
        />
      </label>
      <label>
        Demo tracking reference
        <input
          required
          maxLength={100}
          value={trackingNumber}
          onChange={(e) => setTracking(e.target.value)}
        />
      </label>
      <button className="btn btn-primary" disabled={busy}>
        Record demo shipment
      </button>
    </form>
  );
}

export function DeliveryDetail({ id }: { id: string }) {
  const { requests, ready, busy, advance, refresh, error } = useDelivery();
  const { identity, account, brands } = usePortal();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const request = requests.find((request) => request.id === id);
  const isBuyer = request?.buyerId === identity?.id;
  const isSupplier =
    account?.role === "supplier" && request?.brandId === account.brandId;
  const back =
    account?.role === "admin"
      ? "/admin/requests"
      : isSupplier
        ? "/supplier/requests"
        : "/requests";
  const [confirm, setConfirm] = useState<
    "cancel" | "accept" | "receive" | null
  >(null);
  useEffect(() => {
    setConfirm(null);
  }, [request?.revision]);
  async function act(action: "cancel" | "accept" | "receive") {
    if (!request) return;
    const result = await advance(request.id, request.revision, {
      action,
    } as DeliveryCommand);
    if (result) setConfirm(null);
  }
  return (
    <BuyerGate>
      <div className="portal-page">
        <Link className="text-btn" href={back}>
          Back to requests
        </Link>
        <DeliveryFeedback />
        {!ready ? (
          <p className="muted delivery-note">Loading request…</p>
        ) : !request ? (
          <div className="empty-state">
            <h1>Request unavailable</h1>
            <p>This request could not be found for your account.</p>
            <button
              className="btn btn-secondary"
              onClick={() => void refresh()}
            >
              Refresh requests
            </button>
          </div>
        ) : (
          <>
            <header className="page-intro delivery-note">
              <p className="eyebrow">{deliveryReference(request.id)} · Demo</p>
              <h1>
                {brands.find((brand) => brand.id === request.brandId)?.name ??
                  "Shipping request"}
              </h1>
              <span className="status-pill" role="status">
                {DELIVERY_LABELS[request.status]}
              </span>
            </header>
            <aside className="callout">
              Simulation only. Acceptance creates a demo order. No payment,
              stock reservation or real parcel shipment occurs.
            </aside>
            <div className="delivery-grid">
              <div>
                <section className="summary-card">
                  <h2>Requested gear</h2>
                  <ItemSummary request={request} />
                  <h3>Destination</h3>
                  <p>
                    {request.buyerName}
                    <br />
                    {request.city}, {request.country}
                    {request.postalCode ? ` · ${request.postalCode}` : ""}
                  </p>
                </section>
                {isSupplier &&
                ["requested", "quoted"].includes(request.status) ? (
                  <section className="summary-card delivery-note">
                    <QuoteForm key={request.revision} request={request} />
                    <DeclineForm request={request} />
                  </section>
                ) : null}
                {isSupplier && request.status === "accepted" ? (
                  <section className="summary-card delivery-note">
                    <TrackingForm request={request} />
                  </section>
                ) : null}
                {request.trackingNumber ? (
                  <section className="summary-card delivery-note">
                    <h2>Demo tracking</h2>
                    <p>{request.trackingCarrier}</p>
                    <p className="delivery-tracking">
                      {request.trackingNumber}
                    </p>
                    <p className="muted">
                      Reference recorded by the supplier. Carrier tracking is
                      not connected.
                    </p>
                  </section>
                ) : null}
                <section className="summary-card delivery-note">
                  <h2>Request history</h2>
                  <ol className="delivery-history">
                    {request.history.map((entry, index) => (
                      <li key={index}>
                        <strong>{DELIVERY_LABELS[entry.status]}</strong>
                        <p className="muted">
                          {entry.actor === "buyer" ? "Buyer" : "Supplier"} ·{" "}
                          <time dateTime={entry.at}>
                            {new Date(entry.at).toLocaleString("en-CA", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </time>
                        </p>
                      </li>
                    ))}
                  </ol>
                </section>
                <OrderSupport order={request} />
              </div>
              <aside>
                <section className="summary-card">
                  <h2>Shipping quote</h2>
                  {request.shippingUsd === null ? (
                    <p className="muted">
                      Waiting for the supplier to add shipping costs and
                      estimated delivery details.
                    </p>
                  ) : (
                    <>
                      <dl className="money-grid">
                        <div>
                          <dt>Gear</dt>
                          <dd>{formatUsd(request.itemsSubtotalUsd)}</dd>
                        </div>
                        <div>
                          <dt>Shipping</dt>
                          <dd>{formatUsd(request.shippingUsd)}</dd>
                        </div>
                        <div className="money-grid__total">
                          <dt>Demo total</dt>
                          <dd>
                            {formatUsd(
                              request.itemsSubtotalUsd + request.shippingUsd,
                            )}
                          </dd>
                        </div>
                      </dl>
                      <p>
                        <strong>{request.carrier}</strong>
                        <br />
                        Estimated {request.etaMinDays}–{request.etaMaxDays}{" "}
                        business days
                      </p>
                      <p className="muted">
                        Quote valid until{" "}
                        {request.expiresAt
                          ? new Date(request.expiresAt).toLocaleString(
                              "en-CA",
                              { dateStyle: "medium", timeStyle: "short" },
                            )
                          : "—"}
                        .
                      </p>
                      <h3>Import charges</h3>
                      <p className="delivery-copy">{request.dutiesNote}</p>
                      <p className="muted">
                        Any additional import charges described above are
                        outside the demo total.
                      </p>
                      {quoteExpired(request, now ?? Date.now()) ? (
                        <p className="form-error">
                          This quote has expired. The supplier must update it
                          before you can accept.
                        </p>
                      ) : null}
                    </>
                  )}
                  {request.note ? (
                    <>
                      <h3>Supplier note</h3>
                      <p className="delivery-copy">{request.note}</p>
                    </>
                  ) : null}
                  {isBuyer ? (
                    <div className="delivery-actions">
                      {request.status === "quoted" ? (
                        <button
                          className="btn btn-primary"
                          disabled={
                            busy || quoteExpired(request, now ?? Date.now())
                          }
                          onClick={() => setConfirm("accept")}
                        >
                          Accept demo quote
                        </button>
                      ) : null}
                      {["requested", "quoted"].includes(request.status) ? (
                        <button
                          className="btn btn-secondary"
                          disabled={busy}
                          onClick={() => setConfirm("cancel")}
                        >
                          Cancel request
                        </button>
                      ) : null}
                      {request.status === "shipped" ? (
                        <button
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() => setConfirm("receive")}
                        >
                          Mark demo order received
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  {confirm && isBuyer ? (
                    <div
                      className="delivery-confirm"
                      role="region"
                      aria-label="Confirm demo action"
                    >
                      <p>
                        {confirm === "accept"
                          ? "Confirm this demo order at the quoted total? No payment is taken and stock is not reserved."
                          : confirm === "cancel"
                            ? "Cancel this request? This action closes the request."
                            : "Mark this demo shipment as received?"}
                      </p>
                      <div className="action-row">
                        <button
                          className="btn btn-primary"
                          disabled={busy || Boolean(error)}
                          onClick={() => void act(confirm)}
                        >
                          {busy ? "Saving…" : "Confirm demo action"}
                        </button>
                        <button
                          className="btn btn-secondary"
                          disabled={busy}
                          onClick={() => setConfirm(null)}
                        >
                          Keep reviewing
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {isSupplier || account?.role === "admin" ? (
                    <p className="muted delivery-note">
                      Demo commission ({rateLabel(request.commissionRate)}):{" "}
                      {formatUsd(
                        calcCommission(
                          request.itemsSubtotalUsd,
                          request.commissionRate,
                        ).commissionUsd,
                      )}{" "}
                      on gear only, before payment fees.
                    </p>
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
