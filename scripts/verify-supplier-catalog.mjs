import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import Papa from "papaparse";
import { chromium } from "playwright";
import path from "node:path";
import { ensureDir, resolveArtifactsDir } from "./lib/paths.mjs";

const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const connected = process.env.NEXT_PUBLIC_FGM_DATA_MODE === "supabase";
const artifactsDir = ensureDir(resolveArtifactsDir());
const roles = {
  supplier: {
    id: "00000000-0000-4000-8000-000000000091",
    brandId: "brand-nak-muay-forge",
    email: "catalog-a@example.test",
  },
  other: {
    id: "00000000-0000-4000-8000-000000000092",
    brandId: "brand-siam-strike",
    email: "catalog-b@example.test",
  },
};
const brands = [
  {
    id: roles.supplier.brandId,
    name: "Nak Muay Forge",
    slug: "nak-muay-forge",
    tagline: "Test brand",
    origin: "Thailand",
    description: "Test-only supplier brand",
    accent: "#9A1C23",
  },
  {
    id: roles.other.brandId,
    name: "Siam Strike Co.",
    slug: "siam-strike",
    tagline: "Test brand",
    origin: "Thailand",
    description: "Test-only supplier brand",
    accent: "#222222",
  },
];
const listings = Array.from({ length: 23 }, (_, i) => ({
  id: "catalog-" + String(i).padStart(2, "0"),
  slug: "catalog-" + i,
  brandId: roles.supplier.brandId,
  name: i === 22 ? 'Gi "Élite", 22\nsample' : "Catalog Gear " + i,
  category: i % 2 === 0 ? "gis" : "shorts",
  variantKind: "size",
  summary: "Supplier catalog sample",
  description: "Fictional browser fixture",
  color: "#222222",
  variants: [
    {
      id: "M",
      label: "M",
      sku: "CAT-" + String(i).padStart(3, "0"),
      priceUsd: 80 + i,
      stock: i % 5 === 0 ? 0 : i % 5 === 1 ? 2 : 8,
    },
    ...(i === 2
      ? [{ id: "S", label: "S", sku: "CAT-002-S", priceUsd: 82, stock: 0 }]
      : []),
  ],
  images:
    i === 0
      ? [
          {
            path:
              roles.supplier.brandId +
              "/catalog-00/00000000-0000-4000-8000-000000000001.webp",
            alt: "Fixture photo",
          },
        ]
      : [],
  details:
    i === 0
      ? {
          specifications: [
            { label: "Material", value: "Test supplier fabric" },
          ],
          careInstructions: "Read the label.",
          fitNotes: "Supplier fit note.",
          sizeGuide: {
            basis: "body",
            instructions: "Supplier test measurements",
            columns: [{ name: "Height", unit: "cm" }],
            rows: [{ label: "M", values: ["170–180"] }],
          },
        }
      : undefined,
  status: ["draft", "pending_review", "published", "rejected"][i % 4],
  source: "supplier",
  reviewNote: "PRIVATE_REVIEW_NOT_FOR_EXPORT",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`,
}));
for (let i = 0; i < 2; i++)
  listings.push({
    ...structuredClone(listings[1]),
    id: "foreign-" + i,
    slug: "foreign-" + i,
    brandId: roles.other.brandId,
    name: "Other brand private " + i,
    status: "draft",
    variants: [
      { id: "M", label: "M", sku: "FOREIGN-" + i, priceUsd: 50, stock: 5 },
    ],
  });
const toRow = (item) => ({
  id: item.id,
  slug: item.slug,
  brand_id: item.brandId,
  name: item.name,
  summary: item.summary,
  description: item.description,
  category: item.category,
  color: item.color,
  variant_kind: item.variantKind,
  variants: item.variants,
  images: item.images,
  details: item.details,
  status: item.status,
  revision: 1,
  created_at: item.createdAt,
  updated_at: item.updatedAt,
  submitted_at: null,
  reviewed_at: null,
});
let failRead = false;
let writes = 0;
let activePage;
const errors = [];
const browser = await chromium.launch({ headless: true });
const user = (actor) => ({
  id: actor.id,
  email: actor.email,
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
  const actor = Object.values(roles).find(
    (item) => req.headers().authorization === "Bearer catalog-test-" + item.id,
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
  if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
  if (url.pathname === "/auth/v1/token") {
    const body = req.postDataJSON(),
      selected = Object.values(roles).find((item) => item.email === body.email);
    assert(selected && body.password === "test-only-password");
    return reply({
      access_token: "catalog-test-" + selected.id,
      refresh_token: "test-refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: user(selected),
    });
  }
  if (url.pathname === "/auth/v1/user")
    return actor ? reply(user(actor)) : reply({ msg: "Unauthorized" }, 401);
  if (url.pathname === "/auth/v1/logout")
    return route.fulfill({ status: 204, headers });
  if (url.pathname.startsWith("/rest/v1/") && method !== "GET") {
    writes++;
    throw new Error("Supplier catalog controls must not write data");
  }
  if (url.pathname === "/rest/v1/marketplace_accounts")
    return reply(
      actor
        ? [
            {
              user_id: actor.id,
              role: "supplier",
              name: "Catalog supplier",
              brand_id: actor.brandId,
            },
          ]
        : [],
    );
  if (url.pathname === "/rest/v1/marketplace_brands") return reply(brands);
  if (url.pathname === "/rest/v1/marketplace_listings")
    return failRead
      ? reply({ message: "Test read denied" }, 403)
      : reply(
          listings
            .filter(
              (item) =>
                item.status === "published" || item.brandId === actor?.brandId,
            )
            .map(toRow),
        );
  if (url.pathname === "/rest/v1/marketplace_review_notes")
    return reply(
      listings
        .filter((item) => item.brandId === actor?.brandId)
        .map((item) => ({ listing_id: item.id, note: item.reviewNote })),
    );
  if (url.pathname.startsWith("/rest/v1/") && method === "GET")
    return reply([]);
  throw new Error(
    "Unexpected supplier catalog request " + method + " " + url.pathname,
  );
}
async function choose(page, role) {
  await page.goto(base + "/portal", { waitUntil: "networkidle" });
  if (connected) {
    await page.getByLabel("Email", { exact: true }).fill(roles[role].email);
    await page
      .getByLabel("Password", { exact: true })
      .fill("test-only-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  } else
    await page
      .getByRole("button", {
        name:
          role === "supplier"
            ? /Nak Muay Forge supplier/i
            : /Siam Strike Co. supplier/i,
      })
      .click();
  await page.waitForURL("**/supplier");
}
async function fits(page, width) {
  await page.setViewportSize({ width, height: 950 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Supplier catalog must fit viewport " + width,
  );
}
async function exportRows(page, section) {
  const pending = page.waitForEvent("download");
  await section
    .getByRole("button", { name: "Export matching inventory CSV", exact: true })
    .click();
  const download = await pending;
  assert.equal(download.suggestedFilename(), "fgm-catalog-inventory.csv");
  const csv = await readFile(await download.path(), "utf8");
  assert(
    !csv.includes("FOREIGN-") &&
      !csv.includes("PRIVATE_REVIEW_NOT_FOR_EXPORT") &&
      !csv.includes("/catalog-00/"),
  );
  const parsed = Papa.parse(csv, { header: true });
  assert.deepEqual(parsed.errors, []);
  return parsed.data;
}
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 950 },
  });
  context.setDefaultTimeout(12000);
  context.setDefaultNavigationTimeout(20000);
  if (connected) await context.route("http://127.0.0.1:54321/**", api);
  else
    await context.addInitScript((items) => {
      if (localStorage.getItem("fgm-catalog-fixture")) return;
      localStorage.setItem("fgm-portal-listings", JSON.stringify(items));
      localStorage.setItem(
        "fgm-portal-session",
        JSON.stringify("supplier-nak-muay-forge"),
      );
      localStorage.setItem("fgm-catalog-fixture", "seeded");
    }, listings);
  const page = await context.newPage();
  activePage = page;
  page.on("pageerror", (error) => errors.push(error.message));
  if (connected) await choose(page, "supplier");
  else await page.goto(base + "/supplier", { waitUntil: "networkidle" });
  const catalog = page.getByRole("region", {
    name: "Your products",
    exact: true,
  });
  await page
    .getByTestId("supplier-catalog-loaded")
    .locator("dd")
    .filter({ hasText: /^23$/ })
    .waitFor();
  assert.equal(
    await page.getByTestId("supplier-catalog-gaps").locator("dd").innerText(),
    "22",
  );
  assert.equal(
    await page.getByTestId("supplier-catalog-out").locator("dd").innerText(),
    "5",
  );
  const cards = catalog
    .getByRole("list", { name: "Supplier product results", exact: true })
    .locator(":scope > li");
  assert.equal(await cards.count(), 10);
  for (const width of [375, 1440]) {
    await fits(page, width);
    await page.screenshot({ path: path.join(artifactsDir, `supplier-catalog-${connected ? "connected" : "demo"}-${width}.png`) });
  }
  await catalog
    .getByRole("button", { name: "Next products", exact: true })
    .click();
  await catalog.getByText("Page 2 of 3", { exact: true }).waitFor();
  await catalog
    .getByRole("button", { name: "Next products", exact: true })
    .click();
  await catalog.getByText("Page 3 of 3", { exact: true }).waitFor();
  assert.equal(await cards.count(), 3);
  const all = await exportRows(page, catalog);
  assert.equal(
    all.length,
    24,
    "Export must include all filtered loaded pages and variants",
  );
  assert(all.some((row) => row.product_name === 'Gi "Élite", 22\nsample'));
  await catalog
    .getByLabel("Search products or SKUs", { exact: true })
    .fill("CAT-011");
  await catalog.getByText("Page 1 of 1", { exact: true }).waitFor();
  assert.equal(await cards.count(), 1);
  assert(await cards.getByText("Catalog Gear 11", { exact: true }).isVisible());
  assert.equal(
    await page.getByTestId("supplier-catalog-loaded").locator("dd").innerText(),
    "23",
    "Filters must not change loaded totals",
  );
  await catalog
    .getByLabel("Search products or SKUs", { exact: true })
    .fill("no-product-matches");
  await catalog
    .getByRole("heading", {
      name: "No matching supplier products",
      exact: true,
    })
    .waitFor();
  assert(
    await catalog
      .getByRole("button", {
        name: "Export matching inventory CSV",
        exact: true,
      })
      .isDisabled(),
  );
  await catalog
    .getByRole("button", { name: "Show all supplier products", exact: true })
    .click();
  const refinements = catalog.locator(".supplier-catalog-refinements");
  assert.equal(await refinements.getAttribute("open"), null);
  assert.equal(await catalog.getByLabel("Listing status", { exact: true }).isVisible(), false);
  await catalog.getByText("Filter products", { exact: true }).click();
  assert.equal(await refinements.getAttribute("open"), "");
  await catalog
    .getByLabel("Listing status", { exact: true })
    .selectOption("draft");
  await catalog
    .getByLabel("Product category", { exact: true })
    .selectOption("gis");
  await catalog
    .getByLabel("Inventory filter", { exact: true })
    .selectOption("out");
  assert.equal(await refinements.locator("summary").innerText(), "Filter products (3 active)");
  await refinements.locator("summary").click();
  await catalog.getByText("2 matching products · 10 per page", { exact: true }).waitFor();
  assert.equal(await catalog.getByLabel("Listing status", { exact: true }).isVisible(), false);
  await refinements.locator("summary").click();
  await catalog
    .getByText("2 matching products · 10 per page", { exact: true })
    .waitFor();
  await catalog
    .getByLabel("Content filter", { exact: true })
    .selectOption("complete");
  await catalog
    .getByText("1 matching product · 10 per page", { exact: true })
    .waitFor();
  await cards
    .first()
    .getByText("All content checks filled", { exact: true })
    .click();
  assert(
    await cards
      .first()
      .getByText(/including a matching size guide/)
      .isVisible(),
  );
  await catalog
    .getByRole("button", { name: "Clear catalog filters", exact: true })
    .click();
  await catalog
    .getByLabel("Content filter", { exact: true })
    .selectOption("size-guide");
  await catalog
    .getByText("22 matching products · 10 per page", { exact: true })
    .waitFor();
  await catalog
    .getByRole("button", { name: "Clear catalog filters", exact: true })
    .click();
  await catalog
    .getByLabel("Inventory filter", { exact: true })
    .selectOption("partial");
  await catalog
    .getByText("1 matching product · 10 per page", { exact: true })
    .waitFor();
  assert(await cards.getByText("Catalog Gear 2", { exact: true }).isVisible());
  await catalog
    .getByRole("button", { name: "Clear catalog filters", exact: true })
    .click();
  await catalog
    .getByLabel("Inventory filter", { exact: true })
    .selectOption("out");
  const unavailable = await exportRows(page, catalog);
  assert.equal(unavailable.length, 5);
  assert(unavailable.every((row) => row.stock === "0"));
  await catalog
    .getByRole("button", { name: "Clear catalog filters", exact: true })
    .click();
  await catalog
    .getByLabel("Sort supplier products", { exact: true })
    .selectOption("stock");
  assert(
    await cards
      .first()
      .getByText("Catalog Gear 0", { exact: true })
      .isVisible(),
  );
  await fits(page, 375);
  await fits(page, 320);
  await fits(page, 768);
  await fits(page, 1440);
  if (connected) {
    failRead = true;
    await catalog
      .getByRole("button", { name: "Refresh catalog", exact: true })
      .click();
    const error = page.getByTestId("supplier-catalog-error");
    await error.waitFor();
    assert.equal(await page.getByTestId("supplier-catalog-loaded").count(), 0);
    assert.equal(
      await page
        .getByRole("button", {
          name: "Export matching inventory CSV",
          exact: true,
        })
        .count(),
      0,
    );
    failRead = false;
    await error
      .getByRole("button", { name: "Refresh catalog", exact: true })
      .click();
    await page
      .getByTestId("supplier-catalog-loaded")
      .locator("dd")
      .filter({ hasText: /^23$/ })
      .waitFor();
    await page.goto(base + "/account/settings", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page
      .getByRole("heading", { name: "Sign in to your account", exact: true })
      .waitFor();
  }
  await choose(page, "other");
  await page
    .getByTestId("supplier-catalog-loaded")
    .locator("dd")
    .filter({ hasText: /^2$/ })
    .waitFor();
  assert.equal(
    await catalog
      .getByLabel("Search products or SKUs", { exact: true })
      .inputValue(),
    "",
  );
  assert.equal(
    await catalog
      .getByLabel("Sort supplier products", { exact: true })
      .inputValue(),
    "recent",
  );
  assert.equal(
    await catalog.getByText("Catalog Gear 0", { exact: true }).count(),
    0,
  );
  assert(
    await catalog
      .getByText("Other brand private 0", { exact: true })
      .isVisible(),
  );
  assert.equal(
    writes,
    0,
    "Supplier catalog filtering, paging, refresh and export must not write marketplace data",
  );
  assert.deepEqual(errors, []);
  console.log(
    `SUPPLIER CATALOG PASSED (${connected ? "connected HTTP double" : "demo"}) — scoped loaded totals, search/status/category/stock/content filters, paging/reset, full filtered CSV download, private-field exclusions, account switching, mobile/desktop${connected ? ", read-error recovery and no API writes" : ""}`,
  );
} catch (error) {
  console.error("SUPPLIER CATALOG FAILED", error.stack);
  if (activePage)
    console.error(
      "Catalog test page:",
      await activePage
        .locator("main")
        .innerText()
        .catch(() => "Unavailable"),
    );
  process.exitCode = 1;
} finally {
  await browser.close();
}
