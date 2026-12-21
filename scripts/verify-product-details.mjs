import assert from "node:assert/strict";
import { chromium } from "playwright";
import { verifyContentUpdatesBrowser } from "./lib/verify-content-updates-browser.mjs";
import { verifyVisibilityBrowser } from "./lib/verify-visibility-browser.mjs";

const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const connected = process.env.NEXT_PUBLIC_FGM_DATA_MODE === "supabase";
const browser = await chromium.launch({ headless: true });
const errors = [];
const accounts = {
  supplier: {
    user_id: "00000000-0000-4000-8000-000000000081",
    email: "details-supplier@example.test",
    role: "supplier",
    name: "Supplier A",
    brand_id: "brand-nak-muay-forge",
  },
  admin: {
    user_id: "00000000-0000-4000-8000-000000000082",
    email: "details-admin@example.test",
    role: "admin",
    name: "Admin",
    brand_id: null,
  },
  other: {
    user_id: "00000000-0000-4000-8000-000000000083",
    email: "details-other@example.test",
    role: "supplier",
    name: "Supplier B",
    brand_id: "brand-siam-strike",
  },
};
const brands = [
  {
    id: "brand-nak-muay-forge",
    name: "Nak Muay Forge",
    slug: "nak-muay-forge",
    tagline: "Test brand",
    origin: "Thailand",
    description: "Fictional browser fixture",
    accent: "#9A1C23",
  },
  {
    id: "brand-siam-strike",
    name: "Siam Strike Co.",
    slug: "siam-strike",
    tagline: "Test brand",
    origin: "Thailand",
    description: "Fictional browser fixture",
    accent: "#222222",
  },
];
const listings = [];
const fixture = {
  changes: [],
  dropCreateAck: false,
  dropApproveAck: false,
  dropVisibilityAck: false,
  visibilityWrites: 0,
};
const content = (row) => ({
  name: row.name,
  summary: row.summary,
  description: row.description,
  details: row.details,
});
let writes = 0;
let activePage;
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
  const req = route.request(),
    url = new URL(req.url()),
    method = req.method();
  const account = Object.values(accounts).find(
    (a) => req.headers().authorization === "Bearer details-test-" + a.user_id,
  );
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers":
      "authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,accept,cache-control",
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  };
  const reply = (data, status = 200) =>
    route.fulfill({
      status,
      headers,
      contentType: "application/json",
      body: JSON.stringify(data),
    });
  const single = (row) =>
    req.headers().accept?.includes("vnd.pgrst.object")
      ? reply(row)
      : reply(row ? [row] : []);
  if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
  if (url.pathname === "/auth/v1/token") {
    const body = req.postDataJSON(),
      selected = Object.values(accounts).find((a) => a.email === body.email);
    assert(selected && body.password === "test-only-password");
    return reply({
      access_token: "details-test-" + selected.user_id,
      refresh_token: "test-refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: user(selected),
    });
  }
  if (url.pathname === "/auth/v1/user")
    return account ? reply(user(account)) : reply({ msg: "Unauthorized" }, 401);
  if (url.pathname === "/auth/v1/logout")
    return route.fulfill({ status: 204, headers });
  if (url.pathname === "/rest/v1/marketplace_accounts")
    return reply(account ? [account] : []);
  if (url.pathname === "/rest/v1/marketplace_brands") return reply(brands);
  if (url.pathname === "/rest/v1/marketplace_listings") {
    if (method === "GET")
      return reply(
        listings.filter(
          (row) =>
            (row.status === "published" && !row.paused) ||
            account?.role === "admin" ||
            row.brand_id === account?.brand_id,
        ),
      );
    writes++;
    const input = req.postDataJSON();
    if (method === "POST") {
      assert.equal(account?.role, "supplier");
      assert.equal(input.brand_id, account.brand_id);
      const row = {
        ...input,
        details: {},
        images: [],
        status: "draft",
        revision: 1,
        content_version: 1,
        paused: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        submitted_at: null,
        reviewed_at: null,
      };
      listings.push(row);
      return single(row);
    }
    const row = listings.find(
      (item) =>
        item.id === url.searchParams.get("id")?.replace("eq.", "") &&
        item.revision ===
          Number(url.searchParams.get("revision")?.replace("eq.", "")),
    );
    assert(row && row.brand_id === account?.brand_id);
    if (row.status === "published")
      assert.deepEqual(Object.keys(input), ["variants"]);
    else assert(["draft", "rejected"].includes(row.status));
    Object.assign(row, input, {
      revision: row.revision + 1,
      updated_at: new Date().toISOString(),
    });
    return single(row);
  }
  if (url.pathname === "/rest/v1/rpc/set_listing_visibility") {
    const input = req.postDataJSON(),
      row = listings.find((item) => item.id === input.p_listing_id);
    assert.equal(account?.role, "supplier");
    assert.equal(row?.brand_id, account.brand_id);
    assert.equal(row?.status, "published");
    assert.equal(row.revision, input.p_expected_revision);
    assert.equal(typeof input.p_paused, "boolean");
    assert.notEqual(row.paused, input.p_paused);
    assert.deepEqual(Object.keys(input).sort(), [
      "p_expected_revision",
      "p_listing_id",
      "p_paused",
    ]);
    fixture.visibilityWrites++;
    writes++;
    Object.assign(row, {
      paused: input.p_paused,
      revision: row.revision + 1,
      updated_at: new Date().toISOString(),
    });
    if (fixture.dropVisibilityAck) {
      fixture.dropVisibilityAck = false;
      return reply({ message: "Fixture response lost after commit" }, 503);
    }
    return single(row);
  }
  if (url.pathname === "/rest/v1/rpc/review_marketplace_listing") {
    writes++;
    assert.equal(account?.role, "admin");
    const input = req.postDataJSON(),
      row = listings.find(
        (item) =>
          item.id === input.p_listing_id &&
          item.revision === input.p_expected_revision,
      );
    assert(row?.status === "pending_review");
    Object.assign(row, {
      status: input.p_decision,
      revision: row.revision + 1,
      reviewed_at: new Date().toISOString(),
    });
    return single(row);
  }
  if (url.pathname === "/rest/v1/marketplace_listing_changes") {
    assert(
      account?.role,
      "Only portal accounts load private content proposals",
    );
    return reply(
      fixture.changes.filter(
        (row) => account.role === "admin" || row.brand_id === account.brand_id,
      ),
    );
  }
  if (url.pathname === "/rest/v1/rpc/create_listing_change") {
    writes++;
    const input = req.postDataJSON(),
      listing = listings.find((item) => item.id === input.p_listing_id);
    assert.equal(account?.role, "supplier");
    assert.equal(listing?.status, "published");
    assert.equal(listing.brand_id, account.brand_id);
    assert(
      !fixture.changes.some(
        (row) =>
          row.id === input.p_id ||
          (row.listing_id === listing.id &&
            ["draft", "pending_review", "rejected"].includes(row.status)),
      ),
    );
    const now = new Date().toISOString();
    const row = {
      id: input.p_id,
      listing_id: listing.id,
      brand_id: listing.brand_id,
      created_by: account.user_id,
      base_content_version: listing.content_version,
      base_content: structuredClone(content(listing)),
      proposed_content: structuredClone(content(listing)),
      status: "draft",
      revision: 1,
      review_note: "",
      reviewed_by: null,
      created_at: now,
      updated_at: now,
      submitted_at: null,
      reviewed_at: null,
    };
    fixture.changes.push(row);
    if (fixture.dropCreateAck) {
      fixture.dropCreateAck = false;
      return reply({ message: "Fixture response lost after commit" }, 503);
    }
    return single(row);
  }
  if (url.pathname === "/rest/v1/rpc/advance_listing_change") {
    writes++;
    const input = req.postDataJSON(),
      row = fixture.changes.find((item) => item.id === input.p_id),
      listing = listings.find((item) => item.id === row?.listing_id);
    assert(row && listing && row.revision === input.p_revision);
    const now = new Date().toISOString(),
      data = input.p_data;
    assert(["draft", "pending_review", "rejected"].includes(row.status));
    if (["save", "submit", "withdraw"].includes(input.p_action)) {
      assert.equal(account?.role, "supplier");
      assert.equal(row.brand_id, account.brand_id);
      if (input.p_action === "withdraw") row.status = "withdrawn";
      else {
        assert(["draft", "rejected"].includes(row.status));
        if (input.p_action === "save") {
          assert.deepEqual(Object.keys(data), ["content"]);
          assert.deepEqual(Object.keys(data.content).sort(), [
            "description",
            "details",
            "name",
            "summary",
          ]);
          row.proposed_content = structuredClone(data.content);
        } else {
          assert.notDeepEqual(row.proposed_content, row.base_content);
          row.status = "pending_review";
          row.submitted_at = now;
        }
      }
    } else {
      assert.equal(account?.role, "admin");
      assert.equal(row.status, "pending_review");
      assert.equal(row.base_content_version, listing.content_version);
      assert.deepEqual(row.base_content, content(listing));
      assert(["approve", "reject"].includes(input.p_action));
      row.review_note = data.note ?? "";
      row.reviewed_by = account.user_id;
      row.reviewed_at = now;
      if (input.p_action === "approve") {
        Object.assign(listing, structuredClone(row.proposed_content), {
          content_version: listing.content_version + 1,
          revision: listing.revision + 1,
          updated_at: now,
        });
        row.status = "applied";
      } else {
        assert(data.note.trim());
        row.status = "rejected";
      }
    }
    row.revision++;
    row.updated_at = now;
    if (input.p_action === "approve" && fixture.dropApproveAck) {
      fixture.dropApproveAck = false;
      return reply({ message: "Fixture response lost after commit" }, 503);
    }
    return single(row);
  }
  if (url.pathname.startsWith("/rest/v1/") && method === "GET")
    return reply([]);
  throw new Error(
    "Unexpected details fixture request " + method + " " + url.pathname,
  );
}
async function pageAt(path, width = 1440) {
  const context = await browser.newContext({
    viewport: { width, height: 950 },
  });
  context.setDefaultTimeout(12000);
  context.setDefaultNavigationTimeout(20000);
  if (connected) await context.route("http://127.0.0.1:54321/**", api);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base + path, { waitUntil: "networkidle" });
  return page;
}
let currentRole = null;
async function choose(page, role) {
  if (connected && currentRole) {
    await page.goto(base + "/account/settings", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page
      .getByRole("heading", { name: "Sign in to your account", exact: true })
      .waitFor();
  }
  await page.goto(base + "/portal", { waitUntil: "networkidle" });
  if (connected) {
    await page.getByLabel("Email", { exact: true }).fill(accounts[role].email);
    await page
      .getByLabel("Password", { exact: true })
      .fill("test-only-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  } else
    await page
      .getByRole("button", {
        name:
          role === "admin"
            ? /Marketplace Admin/i
            : role === "other"
              ? /Siam Strike Co. supplier/i
              : /Nak Muay Forge supplier/i,
      })
      .click();
  await page.waitForURL(role === "admin" ? "**/admin" : "**/supplier");
  currentRole = role;
}
async function fits(page, width) {
  await page.setViewportSize({ width, height: 950 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Product details must fit viewport " + width,
  );
}
try {
  const page = await pageAt("/portal");
  activePage = page;
  await choose(page, "supplier");
  await page
    .getByRole("link", { name: "New product draft", exact: true })
    .click();
  await page.getByLabel("Product name", { exact: true }).fill("Pilot Fit Gi");
  await page
    .getByLabel("Summary", { exact: true })
    .fill("A fictional fit workflow product.");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Test supplier measurements, not a real supplier product.");
  await page.getByLabel("Category", { exact: true }).selectOption("gis");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.waitForURL(/\/supplier\/products\/(?!new$).+/);
  const editPath = new URL(page.url()).pathname;
  await page
    .getByRole("button", { name: "Add specification", exact: true })
    .click();
  await page
    .getByLabel("Specification 1 label", { exact: true })
    .fill("Material");
  await page
    .getByLabel("Specification 1 value", { exact: true })
    .fill("Test pearl-weave fabric");
  await page
    .getByLabel("Care instructions", { exact: true })
    .fill("Follow the supplier care label.\nAir dry.");
  await page
    .getByLabel("Fit notes", { exact: true })
    .fill("Pilot-specific fit notes.");
  await page
    .getByLabel("Add a size guide for this product", { exact: true })
    .check();
  await page
    .getByLabel("Measurements describe", { exact: true })
    .selectOption("body");
  await page
    .getByLabel("How to measure", { exact: true })
    .fill("Measure height and body weight for this test chart.");
  await page.getByLabel("Measurement 1 name", { exact: true }).fill("Height");
  await page
    .getByRole("button", { name: "Add measurement", exact: true })
    .click();
  await page.getByLabel("Measurement 2 name", { exact: true }).fill("Weight");
  await page
    .getByLabel("Measurement 2 unit", { exact: true })
    .selectOption("kg");
  for (const [index, label] of ["A0", "A1", "A2"].entries()) {
    await page
      .getByLabel(`${label} measurement 1`, { exact: true })
      .fill(String(155 + index * 10));
    if (label !== "A2")
      await page
        .getByLabel(`${label} measurement 2`, { exact: true })
        .fill(String(50 + index * 10));
  }
  const before = writes;
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByTestId("listing-feedback")
    .filter({ hasText: /Measurement value/ })
    .waitFor();
  assert.equal(writes, before, "An incomplete guide must not start a write");
  await page.getByLabel("A2 measurement 2", { exact: true }).fill("75–89");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByTestId("listing-feedback")
    .filter({ hasText: "Draft saved." })
    .waitFor();
  await fits(page, 375);
  await fits(page, 1440);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(
    await page.getByLabel("A2 measurement 2", { exact: true }).inputValue(),
    "75–89",
  );
  // Renaming a variant cannot silently retain an unrelated chart row.
  await page
    .getByTestId("variant-row")
    .first()
    .getByLabel("Label", { exact: true })
    .fill("A0X");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByTestId("listing-feedback")
    .filter({ hasText: /one row for every current variant/ })
    .waitFor();
  await page
    .getByTestId("variant-row")
    .first()
    .getByLabel("Label", { exact: true })
    .fill("A0");
  await page
    .getByRole("button", { name: "Submit for review", exact: true })
    .click();
  await page
    .getByTestId("listing-feedback")
    .filter({ hasText: "Submitted for admin review." })
    .waitFor();
  assert(
    await page.getByLabel("Care instructions", { exact: true }).isDisabled(),
  );
  await choose(page, "other");
  await page.goto(base + editPath, { waitUntil: "networkidle" });
  await page
    .getByRole("heading", { name: "Listing not found", exact: true })
    .waitFor();
  assert.equal(
    await page.getByLabel("Care instructions", { exact: true }).count(),
    0,
  );
  await choose(page, "admin");
  const review = page
    .getByRole("listitem")
    .filter({ has: page.getByText("Pilot Fit Gi", { exact: true }) })
    .filter({
      has: page.getByRole("button", { name: "Approve", exact: true }),
    });
  await review.getByText("Review product details", { exact: true }).click();
  await review.getByText("Test pearl-weave fabric", { exact: true }).waitFor();
  const chart = review.getByRole("region", {
    name: "Size guide for Pilot Fit Gi",
    exact: true,
  });
  assert(await chart.getByText("75–89", { exact: true }).isVisible());
  await fits(page, 375);
  await fits(page, 1440);
  await review.getByRole("button", { name: "Approve", exact: true }).click();
  await review.waitFor({ state: "detached" });
  await choose(page, "supplier");
  await page.goto(base + editPath, { waitUntil: "networkidle" });
  assert(await page.getByLabel("Fit notes", { exact: true }).isDisabled());
  const productPath = await page
    .getByRole("link", { name: "View in catalog", exact: true })
    .getAttribute("href");
  const inventory = page
    .getByTestId("variant-row")
    .first()
    .getByLabel("Stock", { exact: true });
  await inventory.fill("9");
  await page.getByRole("button", { name: "Save stock", exact: true }).click();
  await page
    .getByTestId("listing-feedback")
    .filter({ hasText: /Stock saved/ })
    .waitFor();
  await page.goto(base + productPath, { waitUntil: "networkidle" });
  await page
    .getByRole("heading", { name: "Pilot Fit Gi", exact: true })
    .waitFor();
  await page.getByRole("button", { name: /^A2 / }).click();
  const publicChart = page.getByRole("region", {
    name: "Size guide for Pilot Fit Gi",
    exact: true,
  });
  assert(
    await publicChart
      .getByRole("row")
      .filter({ hasText: "A2" })
      .getByText("Selected", { exact: true })
      .isVisible(),
  );
  assert(
    await page
      .getByRole("region", { name: "Product care", exact: true })
      .getByText(/Air dry/)
      .isVisible(),
  );
  await fits(page, 375);
  await fits(page, 1440);
  await verifyContentUpdatesBrowser({
    page,
    base,
    connected,
    choose,
    fits,
    editPath,
    productPath,
    fixture,
  });
  await verifyVisibilityBrowser({
    page,
    base,
    connected,
    choose,
    fits,
    editPath,
    productPath,
    fixture,
    pageAt,
  });
  const blank = await pageAt("/portal");
  if (connected) {
    listings.push({
      id: "legacy-details",
      slug: "legacy-details",
      brand_id: brands[0].id,
      name: "Legacy sample gloves",
      summary: "",
      description: "No metadata supplied.",
      category: "gloves",
      color: "#222222",
      variant_kind: "weight",
      variants: [
        { id: "12", label: "12 oz", sku: "LEGACY-12", priceUsd: 80, stock: 5 },
      ],
      status: "published",
      revision: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await blank.goto(base + "/products/legacy-details", {
      waitUntil: "networkidle",
    });
  } else {
    await blank.goto(base + "/products/nak-muay-forge-classic-gloves", {
      waitUntil: "networkidle",
    });
  }
  await blank.getByText(/No size chart has been provided/).waitFor();
  assert.equal(
    await blank.getByRole("region", { name: /Size guide for/ }).count(),
    0,
  );
  if (connected) {
    await blank.goto(base + productPath, { waitUntil: "networkidle" });
    await blank
      .getByRole("region", {
        name: "Size guide for Pilot Fit Gi Updated",
        exact: true,
      })
      .waitFor();
  }
  assert.deepEqual(errors, []);
  console.log(
    `PRODUCT DETAILS PASSED (${connected ? "connected HTTP double" : "demo"}) — draft validation, persistence, variant consistency, review, brand isolation, publication locks, stock preservation, selected-size highlight, explicit units, missing-chart fallback and 375/1440px`,
  );
} catch (error) {
  console.error("PRODUCT DETAILS FAILED", error.stack);
  if (activePage)
    console.error(
      "Product test page:",
      await activePage
        .locator("main")
        .innerText()
        .catch(() => "Unavailable"),
    );
  process.exitCode = 1;
} finally {
  await browser.close();
}
