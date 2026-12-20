import assert from "node:assert/strict";
import { chromium } from "playwright";

// Tests the real connected UI/client against a test-only Supabase HTTP double.
// Database permissions are verified separately in verify-supplier-database.mjs.
const base = process.env.BASE_URL || "http://localhost:3001";
const accounts = [
  {
    user_id: "00000000-0000-4000-8000-000000000001",
    role: "supplier",
    name: "Supplier A",
    brand_id: "brand-nak-muay-forge",
    email: "supplier-a@example.test",
  },
  {
    user_id: "00000000-0000-4000-8000-000000000002",
    role: "supplier",
    name: "Supplier B",
    brand_id: "brand-siam-strike",
    email: "supplier-b@example.test",
  },
  {
    user_id: "00000000-0000-4000-8000-000000000003",
    role: "admin",
    name: "Admin",
    brand_id: null,
    email: "admin@example.test",
  },
  {
    user_id: "00000000-0000-4000-8000-000000000004",
    role: null,
    name: "Pending account",
    brand_id: null,
    email: "pending@example.test",
  },
];
const listings = [];
const notes = new Map();
const user = (account) => ({
  id: account.user_id,
  email: account.email,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
});

async function api(route) {
  const request = route.request();
  const url = new URL(request.url());
  const method = request.method();
  const token = request
    .headers()
    .authorization?.replace("Bearer fgm-test-", "");
  const account = accounts.find((item) => item.user_id === token);
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers":
      "authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,accept",
    "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
  };
  const reply = (data, status = 200) =>
    route.fulfill({
      status,
      headers,
      contentType: "application/json",
      body: JSON.stringify(data),
    });
  if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
  if (url.pathname === "/auth/v1/token") {
    const body = request.postDataJSON();
    const selected = accounts.find((item) => item.email === body.email);
    if (!selected || body.password !== "test-only-password")
      return reply({ msg: "Invalid credentials" }, 400);
    return reply({
      access_token: "fgm-test-" + selected.user_id,
      refresh_token: "test-refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: user(selected),
    });
  }
  if (url.pathname === "/auth/v1/logout")
    return route.fulfill({ status: 204, headers });
  if (url.pathname === "/auth/v1/user")
    return account ? reply(user(account)) : reply({ msg: "Unauthorized" }, 401);
  if (url.pathname === "/rest/v1/marketplace_accounts") {
    return reply(account?.role ? [{ ...account }] : []);
  }
  if (url.pathname === "/rest/v1/marketplace_review_notes") {
    return reply(
      listings
        .filter(
          (item) =>
            account?.role === "admin" || account?.brand_id === item.brand_id,
        )
        .filter((item) => notes.has(item.id))
        .map((item) => ({ listing_id: item.id, note: notes.get(item.id) })),
    );
  }
  const single = (row) =>
    request.headers().accept?.includes("vnd.pgrst.object")
      ? reply(row)
      : reply(row ? [row] : []);
  if (url.pathname === "/rest/v1/marketplace_listings") {
    if (method === "GET")
      return reply(
        listings.filter(
          (item) =>
            item.status === "published" ||
            account?.role === "admin" ||
            account?.brand_id === item.brand_id,
        ),
      );
    if (method === "POST") {
      const input = request.postDataJSON();
      assert.equal(account?.role, "supplier");
      assert.equal(input.brand_id, account.brand_id);
      const now = new Date().toISOString();
      const row = {
        ...input,
        status: "draft",
        revision: 1,
        created_at: now,
        updated_at: now,
        submitted_at: null,
        reviewed_at: null,
      };
      listings.push(row);
      return single(row);
    }
    const id = url.searchParams.get("id")?.replace("eq.", "");
    const revision = Number(
      url.searchParams.get("revision")?.replace("eq.", ""),
    );
    const row = listings.find(
      (item) =>
        item.id === id &&
        item.revision === revision &&
        item.brand_id === account?.brand_id,
    );
    if (!row) return reply([]);
    Object.assign(row, request.postDataJSON(), {
      revision: row.revision + 1,
      updated_at: new Date().toISOString(),
    });
    return single(row);
  }
  if (url.pathname === "/rest/v1/rpc/review_marketplace_listing") {
    const input = request.postDataJSON();
    assert.equal(account?.role, "admin");
    const row = listings.find(
      (item) =>
        item.id === input.p_listing_id &&
        item.revision === input.p_expected_revision,
    );
    assert(row);
    row.status = input.p_decision;
    row.revision += 1;
    notes.set(row.id, input.p_review_note);
    return single(row);
  }
  throw new Error(
    "Unexpected Supabase test request: " + method + " " + url.pathname,
  );
}

const pageErrors = [];
const browser = await chromium.launch({ headless: true });
async function pageFor(account, width = 1280) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
  });
  await context.route("http://127.0.0.1:54321/**", api);
  context.setDefaultTimeout(10000);
  context.setDefaultNavigationTimeout(15000);
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(base + "/portal", { waitUntil: "networkidle" });
  assert.equal(
    await page
      .getByRole("button", { name: /Nak Muay Forge supplier/i })
      .count(),
    0,
    "Connected UI must use real sign-in, not demo role selection",
  );
  if (account) {
    await page.getByLabel("Email", { exact: true }).fill(account.email);
    await page
      .getByLabel("Password", { exact: true })
      .fill("test-only-password");
    if (account === accounts[0]) {
      await page
        .getByLabel("Password", { exact: true })
        .fill("incorrect-test-password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page
        .getByRole("alert")
        .filter({ hasText: "Could not sign in" })
        .waitFor();
      await page
        .getByLabel("Password", { exact: true })
        .fill("test-only-password");
    }
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    if (account.role) {
      await page.waitForURL(
        account.role === "admin" ? "**/admin" : "**/supplier",
      );
    } else {
      await page.getByText(/The marketplace team will assign/).waitFor();
    }
  }
  return page;
}

try {
  const pending = await pageFor(accounts[3]);
  await pending.goto(base + "/admin", { waitUntil: "networkidle" });
  assert(
    await pending
      .getByRole("heading", { name: "Marketplace access pending" })
      .isVisible(),
  );
  const supplier = await pageFor(accounts[0]);
  await supplier.getByRole("link", { name: "New product draft" }).click();
  await supplier.getByLabel("Product name").fill("Shared test gloves");
  await supplier.getByLabel("Summary").fill("Shared catalog test.");
  await supplier
    .getByLabel("Description")
    .fill("Created in the connected portal.");
  await supplier
    .getByRole("button", { name: "Save draft", exact: true })
    .click();
  await supplier
    .getByTestId("listing-status")
    .filter({ hasText: "Draft" })
    .waitFor();
  const listingUrl = supplier.url();

  const outsider = await pageFor(accounts[1]);
  await outsider.goto(listingUrl, { waitUntil: "networkidle" });
  assert(
    await outsider
      .getByRole("heading", { name: "Listing not found" })
      .isVisible(),
  );
  await outsider.goto(base + "/admin", { waitUntil: "networkidle" });
  assert(
    await outsider.getByRole("heading", { name: "Access denied" }).isVisible(),
  );

  await supplier.getByRole("button", { name: "Submit for review" }).click();
  await supplier
    .getByTestId("listing-status")
    .filter({ hasText: "Pending review" })
    .waitFor();
  const admin = await pageFor(accounts[2]);
  await admin.getByRole("button", { name: "Reject", exact: true }).click();
  await supplier.reload({ waitUntil: "networkidle" });
  await supplier.getByTestId("admin-note").waitFor();
  await supplier.getByLabel("Product name").fill("Revised shared gloves");
  await supplier.getByRole("button", { name: "Submit for review" }).click();
  await supplier
    .getByTestId("listing-status")
    .filter({ hasText: "Pending review" })
    .waitFor();
  assert.equal(
    listings[0].name,
    "Revised shared gloves",
    "Submission must include the latest edit",
  );
  await admin.reload({ waitUntil: "networkidle" });
  await admin.getByRole("button", { name: "Approve", exact: true }).click();
  await admin
    .locator(".listing-table li")
    .filter({ hasText: "Revised shared gloves" })
    .filter({ hasText: "Published" })
    .waitFor();

  const shopper = await pageFor(null, 375);
  await shopper.goto(base + "/catalog", { waitUntil: "networkidle" });
  await shopper
    .getByRole("link", { name: "Revised shared gloves", exact: true })
    .click();
  await shopper.getByRole("button", { name: /12 oz/ }).click();
  await shopper.getByRole("button", { name: /Add to cart/ }).click();
  assert.equal(await shopper.locator(".cart-count").innerText(), "1");
  assert.equal(
    await shopper.evaluate(() => localStorage.getItem("fgm-portal-listings")),
    null,
    "Connected listings must not depend on demo localStorage",
  );
  assert(
    await shopper.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "Mobile product must fit the viewport",
  );
  await supplier.goto(base + "/supplier", { waitUntil: "networkidle" });
  await supplier.getByRole("button", { name: "Sign out", exact: true }).click();
  await supplier
    .getByRole("heading", { name: "Sign in required", exact: true })
    .waitFor();
  assert.deepEqual(
    pageErrors,
    [],
    "Connected pages must not raise runtime errors",
  );
  console.log(
    "CONNECTED PORTAL PASSED — independent supplier/admin/shopper browsers, rejection/resubmission, shared catalog, sign-out",
  );
} catch (error) {
  console.error("CONNECTED PORTAL FAILED", error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
