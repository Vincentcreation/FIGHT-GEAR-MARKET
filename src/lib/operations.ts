import type { DeliveryRequest } from "./delivery";
import { deliveryReference, quoteExpired } from "./delivery";
import { calcCommission, roundMoney } from "./money";
import type { PortalAccount, PortalListing } from "./portal";
import type { SupportCase } from "./support";
import { SUPPORT_REASONS, supportIsActive, supportReference } from "./support";
import type { SupplierApplication } from "./supplier-applications";
import type { Brand } from "./types";
import type { ListingChange } from "./listing-changes";

export type ReportingPeriod = "all" | "7d" | "30d";
export type ConfirmedStatus = "accepted" | "shipped" | "delivered";
export type OperationsOrder = {
  request: DeliveryRequest;
  confirmedAt: string;
  brandName: string;
  commissionUsd: number;
  supplierShareUsd: number;
  activeCases: number;
  refundAgreed: boolean;
};
export type OperationsTotals = {
  orders: number;
  gearUsd: number;
  shippingUsd: number;
  commissionUsd: number;
  supplierShareUsd: number;
  refundOrders: number;
};
export type BrandTotals = OperationsTotals & { id: string; name: string };
export type OperationsAction = {
  key: string;
  label: string;
  detail: string;
  href: string;
  at: string;
  priority: number;
};
type OperationsInput = {
  account: PortalAccount | null;
  requests: DeliveryRequest[];
  cases: SupportCase[];
  listings: PortalListing[];
  applications: SupplierApplication[];
  listingChanges?: ListingChange[];
  brands: Brand[];
  period: ReportingPeriod;
  now: number;
};

export function isConfirmedStatus(status: string): status is ConfirmedStatus {
  return ["accepted", "shipped", "delivered"].includes(status);
}
function moneyIsValid(value: number) {
  return (
    Number.isFinite(value) &&
    value >= 0 &&
    roundMoney(value) === value &&
    Number.isSafeInteger(Math.round(value * 100))
  );
}
function orderTotals(orders: OperationsOrder[]): OperationsTotals {
  // Round each order's frozen commission first, then sum integer cents.
  const cents = (pick: (order: OperationsOrder) => number) =>
    orders.reduce((sum, order) => sum + Math.round(pick(order) * 100), 0) / 100;
  return {
    orders: orders.length,
    gearUsd: cents((order) => order.request.itemsSubtotalUsd),
    shippingUsd: cents((order) => order.request.shippingUsd!),
    commissionUsd: cents((order) => order.commissionUsd),
    supplierShareUsd: cents((order) => order.supplierShareUsd),
    refundOrders: orders.filter((order) => order.refundAgreed).length,
  };
}
export function buildOperationsDashboard(input: OperationsInput) {
  const { account, period, now } = input;
  if (
    !account ||
    (account.role !== "admin" &&
      (account.role !== "supplier" || !account.brandId))
  )
    return null;
  const inWorkspace = (brandId: string) =>
    account.role === "admin" || brandId === account.brandId;
  const requests = input.requests.filter(
    (row) => row.simulation === true && inWorkspace(row.brandId),
  );
  const cases = input.cases.filter(
    (row) => row.simulation === true && inWorkspace(row.brandId),
  );
  const listings = input.listings.filter((row) => inWorkspace(row.brandId));
  const contentChanges = (input.listingChanges ?? []).filter(
    (change) =>
      inWorkspace(change.brandId) &&
      listings.some(
        (listing) =>
          listing.id === change.listingId && listing.brandId === change.brandId,
      ),
  );
  const applications = account.role === "admin" ? input.applications : [];
  const names = new Map(input.brands.map((brand) => [brand.id, brand.name]));
  const brandName = (id: string) => names.get(id) ?? id;
  const cutoff =
    period === "all" ? -Infinity : now - (period === "7d" ? 7 : 30) * 86400000;
  const activeCases = cases.filter(supportIsActive);
  const casesByOrder = new Map<string, SupportCase[]>();
  for (const support of cases)
    casesByOrder.set(support.deliveryId, [
      ...(casesByOrder.get(support.deliveryId) ?? []),
      support,
    ]);
  let excludedOrders = 0;
  const orders: OperationsOrder[] = [];
  for (const request of requests) {
    if (!isConfirmedStatus(request.status)) continue;
    const confirmedAt = request.history.find(
      (entry) => entry.action === "accept" && entry.status === "accepted",
    )?.at;
    const timestamp = confirmedAt ? Date.parse(confirmedAt) : NaN;
    if (
      !Number.isFinite(timestamp) ||
      !moneyIsValid(request.itemsSubtotalUsd) ||
      request.shippingUsd === null ||
      !moneyIsValid(request.shippingUsd) ||
      ![0.01, 0.02, 0.05].includes(request.commissionRate)
    ) {
      excludedOrders++;
      continue;
    }
    if (timestamp < cutoff || timestamp > now) continue;
    const commission = calcCommission(
      request.itemsSubtotalUsd,
      request.commissionRate,
    );
    const related = casesByOrder.get(request.id) ?? [];
    orders.push({
      request,
      confirmedAt: confirmedAt!,
      brandName: brandName(request.brandId),
      commissionUsd: commission.commissionUsd,
      supplierShareUsd: commission.sellerPayoutUsd,
      activeCases: related.filter(supportIsActive).length,
      refundAgreed: related.some(
        (row) => row.status === "resolved" && row.resolution === "refund_demo",
      ),
    });
  }
  orders.sort(
    (a, b) =>
      Date.parse(b.confirmedAt) - Date.parse(a.confirmedAt) ||
      a.request.id.localeCompare(b.request.id),
  );
  const brandOrders = new Map<string, OperationsOrder[]>();
  for (const order of orders)
    brandOrders.set(order.request.brandId, [
      ...(brandOrders.get(order.request.brandId) ?? []),
      order,
    ]);
  const byBrand: BrandTotals[] = Array.from(brandOrders, ([id, rows]) => ({
    id,
    name: brandName(id),
    ...orderTotals(rows),
  })).sort((a, b) => a.name.localeCompare(b.name, "en"));
  const progress = { accepted: 0, shipped: 0, delivered: 0 };
  for (const order of orders)
    progress[order.request.status as ConfirmedStatus]++;

  const queue: OperationsAction[] = [];
  const counts = {
    quotesNeeded: 0,
    expiredQuotes: 0,
    awaitingDispatch: 0,
    activeCases: activeCases.length,
    fgmReviews: activeCases.filter((row) => row.escalated).length,
    productReviews: listings.filter((row) => row.status === "pending_review")
      .length,
    applications: applications.filter((row) => row.status === "pending").length,
    drafts: listings.filter((row) => ["draft", "rejected"].includes(row.status))
      .length,
    contentUpdates: contentChanges.filter((change) =>
      account.role === "admin"
        ? change.status === "pending_review"
        : ["draft", "rejected"].includes(change.status),
    ).length,
  };
  for (const request of requests) {
    let label = "";
    let priority = 2;
    if (request.status === "requested") {
      counts.quotesNeeded++;
      label = "Shipping quote needed";
    } else if (quoteExpired(request, now)) {
      counts.expiredQuotes++;
      label = "Expired shipping quote";
      priority = 1;
    } else if (request.status === "accepted") {
      counts.awaitingDispatch++;
      label = "Demo order awaiting dispatch";
      priority = 1;
    }
    if (label)
      queue.push({
        key: "order:" + request.id,
        label,
        detail: `${deliveryReference(request.id)} · ${brandName(request.brandId)} · ${request.buyerName}`,
        href: `/requests/${request.id}`,
        at: request.updatedAt,
        priority,
      });
  }
  for (const support of activeCases) {
    const teamReview = account.role === "admin" && support.escalated;
    if (
      teamReview ||
      ["open", "under_review", "return_in_transit"].includes(support.status)
    )
      queue.push({
        key: "case:" + support.id,
        label: teamReview
          ? "FGM review requested"
          : support.status === "return_in_transit"
            ? "Review recorded demo return"
            : "Customer case needs review",
        detail: `${supportReference(support.id)} · ${brandName(support.brandId)} · ${SUPPORT_REASONS[support.reason]}`,
        href: `/support/${support.id}`,
        at: support.updatedAt,
        priority: teamReview ? 0 : 1,
      });
  }
  for (const listing of listings) {
    if (account.role === "admin" && listing.status === "pending_review")
      queue.push({
        key: "product:" + listing.id,
        label: "Product awaiting approval",
        detail: `${brandName(listing.brandId)} · ${listing.name}`,
        href: "/admin#publication-review",
        at: listing.submittedAt ?? listing.updatedAt,
        priority: 3,
      });
    if (
      account.role === "supplier" &&
      ["draft", "rejected"].includes(listing.status)
    )
      queue.push({
        key: "product:" + listing.id,
        label:
          listing.status === "rejected"
            ? "Product needs revision"
            : "Complete product draft",
        detail: listing.name,
        href: `/supplier/products/${listing.id}`,
        at: listing.updatedAt,
        priority: 4,
      });
  }
  for (const application of applications.filter(
    (row) => row.status === "pending",
  ))
    queue.push({
      key: "application:" + application.id,
      label: "Supplier application to review",
      detail: application.brandName,
      href: "/admin#supplier-applications",
      at: application.createdAt,
      priority: 3,
    });
  for (const change of contentChanges) {
    const reviewing =
      account.role === "admin" && change.status === "pending_review";
    const revising =
      account.role === "supplier" && ["draft", "rejected"].includes(change.status);
    if (!reviewing && !revising) continue;
    const listing = listings.find((row) => row.id === change.listingId)!;
    queue.push({
      key: "content:" + change.id,
      label: reviewing
        ? "Published content awaiting review"
        : change.status === "rejected"
          ? "Content update needs revision"
          : "Complete content update",
      detail: `${brandName(change.brandId)} · ${listing.name}`,
      href: reviewing
        ? "/admin#content-review"
        : `/supplier/products/${listing.id}/changes`,
      at: reviewing ? change.submittedAt ?? change.updatedAt : change.updatedAt,
      priority: reviewing ? 3 : 4,
    });
  }
  queue.sort(
    (a, b) =>
      a.priority - b.priority ||
      (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0) ||
      a.key.localeCompare(b.key),
  );
  activeCases.sort(
    (a, b) =>
      Number(b.escalated) - Number(a.escalated) ||
      Date.parse(a.updatedAt) - Date.parse(b.updatedAt) ||
      a.id.localeCompare(b.id),
  );
  return {
    totals: orderTotals(orders),
    orders,
    byBrand,
    progress,
    counts,
    queue,
    activeCases,
    excludedOrders,
  };
}
export function filterOperationsOrders(
  orders: OperationsOrder[],
  filters: { search: string; brandId: string; status: string },
) {
  const search = filters.search.trim().toLocaleLowerCase("en");
  return orders.filter((order) => {
    const request = order.request;
    if (filters.brandId && request.brandId !== filters.brandId) return false;
    if (filters.status && request.status !== filters.status) return false;
    const text = [
      deliveryReference(request.id),
      request.id,
      request.buyerName,
      request.country,
      request.city,
      order.brandName,
      ...request.items.flatMap((item) => [
        item.productName,
        item.variantLabel,
        item.sku,
      ]),
    ]
      .join(" ")
      .toLocaleLowerCase("en");
    return !search || text.includes(search);
  });
}
