"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePortal } from "@/context/PortalContext";
import { useDelivery } from "@/context/DeliveryContext";
import { useSupport } from "@/context/SupportContext";
import {
  buildOperationsDashboard,
  filterOperationsOrders,
  type ReportingPeriod,
} from "@/lib/operations";
import { DELIVERY_LABELS, deliveryReference } from "@/lib/delivery";
import {
  SUPPORT_REASONS,
  SUPPORT_STATUSES,
  supportReference,
} from "@/lib/support";
import { formatUsd, rateLabel } from "@/lib/money";
import type { PortalAccount } from "@/lib/portal";

function Metric({
  label,
  value,
  note,
  testId,
}: {
  label: string;
  value: string | number;
  note: string;
  testId: string;
}) {
  return (
    <div className="ops-metric" data-testid={testId}>
      <dt>{label}</dt>
      <dd>{value}</dd>
      <p>{note}</p>
    </div>
  );
}

function OperationsView({ account }: { account: PortalAccount }) {
  const portal = usePortal();
  const delivery = useDelivery();
  const support = useSupport();
  const [period, setPeriod] = useState<ReportingPeriod>("all");
  const [search, setSearch] = useState("");
  const [brandId, setBrand] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((value) => value + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  const ready = portal.hydrated && delivery.ready && support.ready;
  const sources = [
    portal.error ? "Marketplace" : null,
    delivery.error ? "Delivery" : null,
    support.error ? "Support" : null,
  ].filter(Boolean);
  const failed = sources.length > 0 || refreshError;
  const report =
    ready && !failed
      ? buildOperationsDashboard({
          account,
          requests: delivery.requests,
          cases: support.cases,
          listings: portal.listings,
          applications: portal.applications,
          listingChanges: portal.listingChanges,
          brands: portal.brands,
          period,
          now: Date.now(),
        })
      : null;
  const admin = account.role === "admin";
  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshError(false);
    try {
      const results = await Promise.allSettled([
        portal.refresh(),
        delivery.refresh(),
        support.refresh(),
      ]);
      setRefreshError(results.some((result) => result.status === "rejected"));
    } finally {
      setRefreshing(false);
    }
  }
  const rows = report
    ? filterOperationsOrders(report.orders, { search, brandId, status })
    : [];
  const pageCount = Math.max(1, Math.ceil(rows.length / 10));
  const currentPage = Math.min(page, pageCount);
  const shown = rows.slice((currentPage - 1) * 10, currentPage * 10);
  return (
    <section
      className="ops-dashboard"
      aria-labelledby="operations-title"
      data-testid="operations-dashboard"
    >
      <header className="ops-header">
        <div>
          <p className="eyebrow">Demo operations</p>
          <h2 id="operations-title">Your corner. Under control.</h2>
          <p>
            Quote-based orders, gross estimates and the next actions for{" "}
            {admin ? "FGM" : "your brand"}.
          </p>
        </div>
        <div className="ops-controls">
          <label htmlFor="ops-period">Reporting period</label>
          <select
            id="ops-period"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value as ReportingPeriod);
              setPage(1);
            }}
          >
            <option value="all">All loaded records</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
          <button
            className="btn btn-secondary"
            disabled={refreshing || delivery.busy || support.busy}
            onClick={() => void refresh()}
          >
            {refreshing ? "Refreshing dashboard…" : "Refresh dashboard"}
          </button>
        </div>
      </header>
      {failed ? (
        <div
          className="ops-message"
          role="alert"
          data-testid="operations-error"
        >
          <h3>Dashboard data unavailable</h3>
          <p>
            {sources.length
              ? `${sources.join(", ")} data could not be loaded.`
              : "The dashboard refresh could not be confirmed."}{" "}
            Refresh to load a complete view.
          </p>
          <p className="muted">
            Figures are hidden until all sources are available.
          </p>
        </div>
      ) : !ready || !report ? (
        <p className="ops-message" role="status">
          Loading operations overview…
        </p>
      ) : (
        <>
          <div className="ops-report">
            <dl className="ops-metrics">
              <Metric
                label="Confirmed demo orders"
                value={report.totals.orders}
                note="Accepted quotes in this period"
                testId="ops-order-count"
              />
              <Metric
                label="Gross gear value"
                value={formatUsd(report.totals.gearUsd)}
                note="USD · Shipping excluded"
                testId="ops-gear-value"
              />
              <Metric
                label="Estimated FGM commission"
                value={formatUsd(report.totals.commissionUsd)}
                note="Frozen rate on each order"
                testId="ops-commission"
              />
              <Metric
                label={
                  admin
                    ? "Supplier share before fees"
                    : "Your share before fees"
                }
                value={formatUsd(report.totals.supplierShareUsd)}
                note="Gear only · Before other costs"
                testId="ops-supplier-share"
              />
            </dl>
            <p className="ops-scope">
              Figures summarize loaded demo records. Confirmed orders use the
              quote acceptance date. Last 7/30 days are rolling periods. Gross
              estimates exclude shipping and are not adjusted by demo refund
              decisions. No money is collected or paid out. Quick-checkout
              simulations are separate.
            </p>
            {report.excludedOrders ? (
              <p className="callout" role="note">
                {report.excludedOrders} confirmed demo record
                {report.excludedOrders === 1 ? " has" : "s have"} incomplete
                totals or an acceptance date and{" "}
                {report.excludedOrders === 1 ? "is" : "are"} excluded from
                reports.
              </p>
            ) : null}
            <div
              className="ops-progress"
              aria-label="Confirmed demo order progress"
            >
              <div>
                <span>Awaiting dispatch</span>
                <strong data-testid="ops-awaiting-dispatch-period">
                  {report.progress.accepted}
                </strong>
              </div>
              <div>
                <span>Demo shipment recorded</span>
                <strong>{report.progress.shipped}</strong>
              </div>
              <div>
                <span>Marked received</span>
                <strong>{report.progress.delivered}</strong>
              </div>
              <div>
                <span>Orders with a demo refund agreement</span>
                <strong data-testid="ops-refund-orders">
                  {report.totals.refundOrders}
                </strong>
              </div>
            </div>
          </div>

          <section
            className="ops-section"
            aria-labelledby="ops-attention-title"
          >
            <div className="section__head">
              <div>
                <p className="eyebrow">All dates</p>
                <h3 id="ops-attention-title">Needs attention</h3>
              </div>
              <span className="ops-counter">
                {report.queue.length} open action
                {report.queue.length === 1 ? "" : "s"}
              </span>
            </div>
            <dl className="ops-counts">
              <div>
                <dt>Quotes needed</dt>
                <dd data-testid="ops-quotes-needed">
                  {report.counts.quotesNeeded}
                </dd>
              </div>
              <div>
                <dt>Expired quotes</dt>
                <dd data-testid="ops-expired-quotes">
                  {report.counts.expiredQuotes}
                </dd>
              </div>
              <div>
                <dt>Awaiting dispatch</dt>
                <dd data-testid="ops-awaiting-dispatch">
                  {report.counts.awaitingDispatch}
                </dd>
              </div>
              <div>
                <dt>Active customer cases</dt>
                <dd data-testid="ops-active-cases">
                  {report.counts.activeCases}
                </dd>
              </div>
              {admin ? (
                <>
                  <div>
                    <dt>FGM review requests</dt>
                    <dd data-testid="ops-fgm-reviews">
                      {report.counts.fgmReviews}
                    </dd>
                  </div>
                  <div>
                    <dt>Supplier applications</dt>
                    <dd>{report.counts.applications}</dd>
                  </div>
                </>
              ) : (
                <div>
                  <dt>Drafts to complete</dt>
                  <dd>{report.counts.drafts}</dd>
                </div>
              )}
              <div>
                <dt>Product reviews</dt>
                <dd>{report.counts.productReviews}</dd>
              </div>
              <div>
                <dt>
                  {admin ? "Content updates to review" : "Content updates to finish"}
                </dt>
                <dd data-testid="ops-content-updates">
                  {report.counts.contentUpdates}
                </dd>
              </div>
            </dl>
            {report.queue.length ? (
              <ul className="ops-actions">
                {report.queue.slice(0, 8).map((action) => (
                  <li key={action.key}>
                    <div>
                      <strong>{action.label}</strong>
                      <p className="muted">{action.detail}</p>
                    </div>
                    <Link className="text-btn" href={action.href}>
                      Open task
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ops-empty">
                Nothing needs your attention right now.
              </p>
            )}
            <p className="muted">
              FGM review requests come first for admins, followed by order and
              customer actions. Oldest updates appear first within each
              priority. Showing up to eight actions.
            </p>
          </section>

          {admin ? (
            <section className="ops-section" aria-labelledby="ops-brand-title">
              <h3 id="ops-brand-title">By supplier brand</h3>
              <p className="muted">
                Same reporting period · Gross gear figures · Commission rounded
                per order.
              </p>
              {report.byBrand.length ? (
                <div
                  className="ops-table-wrap"
                  role="region"
                  aria-label="Supplier brand totals"
                  tabIndex={0}
                >
                  <table className="ops-table">
                    <thead>
                      <tr>
                        <th scope="col">Brand</th>
                        <th scope="col">Demo orders</th>
                        <th scope="col">Gear value</th>
                        <th scope="col">Estimated commission</th>
                        <th scope="col">Supplier share before fees</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byBrand.map((brand) => (
                        <tr key={brand.id}>
                          <th scope="row">{brand.name}</th>
                          <td>{brand.orders}</td>
                          <td>{formatUsd(brand.gearUsd)}</td>
                          <td>{formatUsd(brand.commissionUsd)}</td>
                          <td>{formatUsd(brand.supplierShareUsd)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="ops-empty">
                  No confirmed quote-based orders in this period.
                </p>
              )}
            </section>
          ) : null}

          <section
            className="ops-section"
            id="demo-order-register"
            aria-labelledby="ops-orders-title"
          >
            <h3 id="ops-orders-title">Demo order register</h3>
            <p className="muted">
              Search and register filters affect this list. Overview totals use
              the reporting period above.
            </p>
            <div className="ops-register-filters">
              <label htmlFor="ops-search">
                Search demo orders
                <input
                  id="ops-search"
                  type="search"
                  maxLength={200}
                  placeholder="Order, buyer, gear, SKU or brand"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
              {admin ? (
                <label htmlFor="ops-brand">
                  Order brand
                  <select
                    id="ops-brand"
                    value={brandId}
                    onChange={(e) => {
                      setBrand(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All brands</option>
                    {portal.brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label htmlFor="ops-status">
                Order status
                <select
                  id="ops-status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All confirmed orders</option>
                  <option value="accepted">Awaiting dispatch</option>
                  <option value="shipped">Demo shipment recorded</option>
                  <option value="delivered">Marked received</option>
                </select>
              </label>
            </div>
            <p className="muted" aria-live="polite">
              {rows.length} matching demo order{rows.length === 1 ? "" : "s"}
            </p>
            {shown.length ? (
              <>
                <p className="ops-scroll-hint">
                  Scroll the table to view all columns.
                </p>
                <div
                  className="ops-table-wrap"
                  role="region"
                  aria-label="Demo order table"
                  tabIndex={0}
                >
                  <table className="ops-table ops-order-table">
                    <thead>
                      <tr>
                        <th scope="col">Order / buyer</th>
                        {admin ? <th scope="col">Brand</th> : null}
                        <th scope="col">Gear / shipping</th>
                        <th scope="col">FGM commission</th>
                        <th scope="col">Supplier share</th>
                        <th scope="col">Progress</th>
                        <th scope="col">Customer cases</th>
                        <th scope="col">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((order) => (
                        <tr key={order.request.id}>
                          <th scope="row">
                            <strong>
                              {deliveryReference(order.request.id)}
                            </strong>
                            <span>{order.request.buyerName}</span>
                            <span className="muted">
                              {new Date(order.confirmedAt).toLocaleDateString(
                                "en-CA",
                                {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                },
                              )}{" "}
                              · {order.request.country}
                            </span>
                          </th>
                          {admin ? <td>{order.brandName}</td> : null}
                          <td>
                            <strong>
                              {formatUsd(order.request.itemsSubtotalUsd)}
                            </strong>
                            <span className="muted">
                              {formatUsd(order.request.shippingUsd!)} shipping
                            </span>
                          </td>
                          <td>
                            <strong>{formatUsd(order.commissionUsd)}</strong>
                            <span className="muted">
                              {rateLabel(order.request.commissionRate)} on gear
                            </span>
                          </td>
                          <td>{formatUsd(order.supplierShareUsd)}</td>
                          <td>{DELIVERY_LABELS[order.request.status]}</td>
                          <td>
                            {order.activeCases} active
                            {order.refundAgreed ? (
                              <span className="ops-refund">
                                Demo refund agreed
                              </span>
                            ) : null}
                          </td>
                          <td>
                            <Link
                              className="text-btn"
                              href={`/requests/${order.request.id}`}
                            >
                              Open order
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="ops-pagination">
                  <button
                    className="btn btn-secondary"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous orders
                  </button>
                  <span>
                    Page {currentPage} of {pageCount}
                  </span>
                  <button
                    className="btn btn-secondary"
                    disabled={currentPage >= pageCount}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Next orders
                  </button>
                </div>
              </>
            ) : (
              <p className="ops-empty">No demo orders match these filters.</p>
            )}
          </section>

          <section className="ops-section" aria-labelledby="ops-cases-title">
            <div className="section__head">
              <div>
                <p className="eyebrow">All dates</p>
                <h3 id="ops-cases-title">Open customer cases</h3>
              </div>
              <Link
                className="text-btn"
                href={admin ? "/admin/support" : "/supplier/support"}
              >
                Open support inbox
              </Link>
            </div>
            {report.activeCases.length ? (
              <ul className="ops-actions">
                {report.activeCases.slice(0, 5).map((support) => (
                  <li key={support.id}>
                    <div>
                      <strong>
                        {supportReference(support.id)} ·{" "}
                        {SUPPORT_REASONS[support.reason]}
                      </strong>
                      <p className="muted">
                        {portal.brands.find(
                          (brand) => brand.id === support.brandId,
                        )?.name ?? support.brandId}{" "}
                        · {SUPPORT_STATUSES[support.status]}
                      </p>
                      {support.escalated ? (
                        <span className="ops-refund">FGM review requested</span>
                      ) : null}
                    </div>
                    <Link className="text-btn" href={`/support/${support.id}`}>
                      Open case
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ops-empty">No active customer cases.</p>
            )}
            <p className="muted">
              Showing up to five active cases. Open the inbox for complete
              conversations and closed history.
            </p>
          </section>
        </>
      )}
    </section>
  );
}

export function OperationsDashboard() {
  const { account, identity } = usePortal();
  if (!account || account.id !== identity?.id) return null;
  return (
    <OperationsView
      key={`${account.id}:${account.role}:${account.brandId ?? ""}`}
      account={account}
    />
  );
}
