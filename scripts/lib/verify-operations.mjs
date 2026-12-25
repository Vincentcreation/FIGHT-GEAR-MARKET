import assert from "node:assert/strict";

const usd = (value) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    value,
  );
export async function assertOperationsSummary(
  page,
  { orders, gear, commission, share },
) {
  await page
    .getByTestId("ops-order-count")
    .locator("dd")
    .filter({ hasText: new RegExp("^" + String(orders) + "$") })
    .waitFor();
  assert.equal(
    await page.getByTestId("ops-order-count").locator("dd").innerText(),
    String(orders),
  );
  for (const [id, value] of [
    ["ops-gear-value", gear],
    ["ops-commission", commission],
    ["ops-supplier-share", share],
  ])
    assert.equal(
      await page.getByTestId(id).locator("dd").innerText(),
      usd(value),
    );
}
async function registerFilters(page, { buyerName, brandId }) {
  await page
    .getByRole("combobox", { name: "Reporting period", exact: true })
    .selectOption("7d");
  await page
    .getByRole("combobox", { name: "Reporting period", exact: true })
    .selectOption("30d");
  await page
    .getByRole("combobox", { name: "Reporting period", exact: true })
    .selectOption("all");
  await page
    .getByRole("searchbox", { name: "Search demo orders", exact: true })
    .fill("no-such-demo-order");
  await page
    .getByText("No demo orders match these filters.", { exact: true })
    .waitFor();
  assert.equal(
    await page.getByTestId("ops-order-count").locator("dd").innerText(),
    "1",
    "Register search does not change overview totals",
  );
  await page
    .getByRole("searchbox", { name: "Search demo orders", exact: true })
    .fill(buyerName);
  await page
    .getByRole("combobox", { name: "Order status", exact: true })
    .selectOption("accepted");
  await page
    .getByText("No demo orders match these filters.", { exact: true })
    .waitFor();
  await page
    .getByRole("combobox", { name: "Order status", exact: true })
    .selectOption("delivered");
  const table = page.getByRole("region", {
    name: "Demo order table",
    exact: true,
  });
  await table.waitFor();
  assert.equal(await table.locator("tbody tr").count(), 1);
  if (brandId) {
    await page
      .getByRole("combobox", { name: "Order brand", exact: true })
      .selectOption("brand-siam-strike");
    await page
      .getByText("No demo orders match these filters.", { exact: true })
      .waitFor();
    await page
      .getByRole("combobox", { name: "Order brand", exact: true })
      .selectOption(brandId);
    await table.waitFor();
  }
  await page
    .getByRole("searchbox", { name: "Search demo orders", exact: true })
    .fill("");
  await page
    .getByRole("combobox", { name: "Order status", exact: true })
    .selectOption("");
  if (brandId)
    await page
      .getByRole("combobox", { name: "Order brand", exact: true })
      .selectOption("");
}
export async function verifyDemoOperations({
  page,
  base,
  chooseSupplier,
  noOverflow,
}) {
  const go = (path) => page.goto(base + path, { waitUntil: "networkidle" });
  await go("/admin");
  await assertOperationsSummary(page, {
    orders: 1,
    gear: 14,
    commission: 0.7,
    share: 13.3,
  });
  assert.equal(
    await page.getByTestId("ops-refund-orders").innerText(),
    "1",
    "Demo refund outcome is flagged without netting estimates",
  );
  assert.equal(await page.getByTestId("ops-active-cases").innerText(), "0");
  await registerFilters(page, {
    buyerName: "Demo Fighter",
    brandId: "brand-nak-muay-forge",
  });
  await page.setViewportSize({ width: 375, height: 950 });
  await noOverflow();
  await page.setViewportSize({ width: 1440, height: 950 });
  await noOverflow();
  await go("/cart");
  await page
    .locator(".commission-disclosure")
    .getByText("Commission demo", { exact: true })
    .click();
  await page.getByRole("button", { name: "1%", exact: true }).click();
  await page
    .getByRole("button", { name: "Place simulated order", exact: true })
    .click();
  await page.waitForURL("**/order/**");
  await go("/admin");
  await assertOperationsSummary(page, {
    orders: 1,
    gear: 14,
    commission: 0.7,
    share: 13.3,
  });
  // Test-only data in this disposable browser exercises paging and fresh reads.
  const original = await page.evaluate(() =>
    localStorage.getItem("fgm-demo-delivery-requests"),
  );
  await page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem("fgm-demo-delivery-requests"));
    const source = rows.find((row) => row.status === "delivered");
    const extra = Array.from({ length: 10 }, (_, index) => ({
      ...structuredClone(source),
      id: `12345678-1234-4234-8234-${String(index + 1).padStart(12, "0")}`,
      buyerName: "Pagination demo " + index,
    }));
    localStorage.setItem(
      "fgm-demo-delivery-requests",
      JSON.stringify([...rows, ...extra]),
    );
  });
  await page
    .getByRole("button", { name: "Refresh dashboard", exact: true })
    .click();
  await assertOperationsSummary(page, {
    orders: 11,
    gear: 154,
    commission: 7.7,
    share: 146.3,
  });
  const register = page.getByRole("region", {
    name: "Demo order table",
    exact: true,
  });
  assert.equal(await register.locator("tbody tr").count(), 10);
  await page.getByRole("button", { name: "Next orders", exact: true }).click();
  assert.equal(await register.locator("tbody tr").count(), 1);
  await page.getByText("Page 2 of 2", { exact: true }).waitFor();
  await page
    .getByRole("searchbox", { name: "Search demo orders", exact: true })
    .fill("Demo Fighter");
  await page.getByText("Page 1 of 1", { exact: true }).waitFor();
  assert.equal(await register.locator("tbody tr").count(), 1);
  await page.evaluate(
    (raw) => localStorage.setItem("fgm-demo-delivery-requests", raw),
    original,
  );
  await page
    .getByRole("searchbox", { name: "Search demo orders", exact: true })
    .fill("");
  await page
    .getByRole("button", { name: "Refresh dashboard", exact: true })
    .click();
  await assertOperationsSummary(page, {
    orders: 1,
    gear: 14,
    commission: 0.7,
    share: 13.3,
  });
  await chooseSupplier("Siam Strike Co.");
  await assertOperationsSummary(page, {
    orders: 0,
    gear: 0,
    commission: 0,
    share: 0,
  });
  assert.equal(
    await page
      .getByTestId("operations-dashboard")
      .getByText("Demo Fighter", { exact: true })
      .count(),
    0,
  );
  await chooseSupplier();
  await assertOperationsSummary(page, {
    orders: 1,
    gear: 14,
    commission: 0.7,
    share: 13.3,
  });
  assert.equal(
    await page
      .getByRole("combobox", { name: "Order brand", exact: true })
      .count(),
    0,
  );
  console.log(
    "OPERATIONS DEMO PASSED — gross/frozen commission, refund flags, period/register filters, 375/1440px, paging, fresh reads, quick-checkout exclusion and supplier isolation",
  );
}

export async function verifyConnectedOperations({
  admin,
  supplier,
  other,
  base,
  order,
  brandId,
  setReadFailure,
  writeCount,
}) {
  const go = (page, path) =>
    page.goto(base + path, { waitUntil: "networkidle" });
  const before = writeCount();
  const gear = Number(order.items_subtotal_usd);
  const commission =
    Math.round((gear * Number(order.commission_rate) + Number.EPSILON) * 100) /
    100;
  const share = Math.round((gear - commission + Number.EPSILON) * 100) / 100;
  await go(admin, "/admin");
  await assertOperationsSummary(admin, { orders: 1, gear, commission, share });
  assert.equal(await admin.getByTestId("ops-refund-orders").innerText(), "1");
  assert.equal(await admin.getByTestId("ops-active-cases").innerText(), "0");
  await registerFilters(admin, { buyerName: "Demo Buyer", brandId });
  await admin.setViewportSize({ width: 375, height: 950 });
  assert(
    await admin.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Connected dashboard fits mobile",
  );
  await admin.setViewportSize({ width: 1440, height: 950 });
  await go(supplier, "/supplier");
  await assertOperationsSummary(supplier, {
    orders: 1,
    gear,
    commission,
    share,
  });
  assert.equal(
    await supplier
      .getByRole("combobox", { name: "Order brand", exact: true })
      .count(),
    0,
  );
  await go(other, "/supplier");
  await assertOperationsSummary(other, {
    orders: 0,
    gear: 0,
    commission: 0,
    share: 0,
  });
  assert.equal(
    await other
      .getByTestId("operations-dashboard")
      .getByText("Demo Buyer", { exact: true })
      .count(),
    0,
  );
  setReadFailure(true);
  await admin
    .getByRole("button", { name: "Refresh dashboard", exact: true })
    .click();
  await admin.getByTestId("operations-error").waitFor();
  assert.equal(
    await admin.getByTestId("ops-order-count").count(),
    0,
    "A source error hides aggregates instead of displaying zero/partial totals",
  );
  setReadFailure(false);
  await admin
    .getByRole("button", { name: "Refresh dashboard", exact: true })
    .click();
  await assertOperationsSummary(admin, { orders: 1, gear, commission, share });
  assert.equal(await admin.getByTestId("operations-error").count(), 0);
  assert.equal(
    writeCount(),
    before,
    "The operations dashboard, filters and refresh perform no data writes",
  );
  console.log(
    "CONNECTED OPERATIONS PASSED — role-scoped figures, frozen rates, search/brand/status/period filters, mobile, source-error hiding/recovery and read-only requests",
  );
}
