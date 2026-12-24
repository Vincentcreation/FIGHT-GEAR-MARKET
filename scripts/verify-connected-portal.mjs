import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import {
  createSupportDouble,
  verifyConnectedSupport,
} from "./lib/connected-support-double.mjs";
import { verifyConnectedOperations } from "./lib/verify-operations.mjs";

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
const brands = [
  {
    id: "brand-nak-muay-forge",
    slug: "nak-muay-forge",
    name: "Nak Muay Forge",
    tagline: "Pilot brand",
    origin: "Bangkok, Thailand",
    description: "Fictional pilot brand.",
    website: "",
    accent: "#B42318",
  },
  {
    id: "brand-siam-strike",
    slug: "siam-strike",
    name: "Siam Strike Co.",
    tagline: "Pilot brand",
    origin: "Chiang Mai, Thailand",
    description: "Fictional pilot brand.",
    website: "",
    accent: "#0F6E56",
  },
  {
    id: "brand-rama-ringwear",
    slug: "rama-ringwear",
    name: "Rama Ringwear",
    tagline: "Pilot brand",
    origin: "Phuket, Thailand",
    description: "Fictional pilot brand.",
    website: "",
    accent: "#1849A9",
  },
];
const applications = [];
const listings = [];
const deliveries = [];
const supportDouble = createSupportDouble();
let deliveryFault = null;
let importFault = null;
let importRequests = 0;
let operationsReadFailure = false;
let dataWrites = 0;
const notes = new Map();
const photos = new Map();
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
      "authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,accept,x-upsert,cache-control",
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
  if (
    url.pathname.startsWith("/rest/v1/") &&
    ["POST", "PATCH", "DELETE"].includes(method)
  )
    dataWrites++;
  if (url.pathname === "/auth/v1/signup") {
    const body = request.postDataJSON();
    const buyerSignup = body.email === "new-buyer@example.test";
    assert.equal(
      url.searchParams.get("redirect_to"),
      base + (buyerSignup ? "/account" : "/sell"),
    );
    assert.equal(body.password, "test-only-password");
    assert(!body.data?.role, "Sign-up must not assign a marketplace role");
    const created = {
      user_id: buyerSignup
        ? "00000000-0000-4000-8000-000000000006"
        : "00000000-0000-4000-8000-000000000005",
      role: null,
      name: "New applicant",
      brand_id: null,
      email: body.email,
      confirmed: false,
    };
    accounts.push(created);
    return reply(user(created));
  }
  if (url.pathname === "/auth/v1/token") {
    const body = request.postDataJSON();
    const selected = accounts.find((item) => item.email === body.email);
    if (
      !selected ||
      selected.confirmed === false ||
      body.password !== "test-only-password"
    )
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
  const storageBase = "/storage/v1/object/";
  if (url.pathname.startsWith(storageBase)) {
    const signed = url.pathname.startsWith(storageBase + "sign/");
    const key = decodeURIComponent(
      url.pathname.slice((storageBase + (signed ? "sign/" : "")).length),
    );
    const path = key.slice("fgm-product-photos/".length);
    const listing = listings.find((item) =>
      path.startsWith(`${item.brand_id}/${item.id}/`),
    );
    const allowed =
      listing &&
      (account?.role === "admin" ||
        listing.brand_id === account?.brand_id ||
        (listing.status === "published" &&
          listing.images?.some((image) => image.path === path)));
    if (signed && method === "POST") {
      if (!allowed || !photos.has(path))
        return reply({ message: "Not found" }, 404);
      return reply({
        signedURL:
          "/object/sign/fgm-product-photos/" + path + "?token=fgm-test-photo",
      });
    }
    if (signed && method === "GET") {
      assert.equal(url.searchParams.get("token"), "fgm-test-photo");
      const photo = photos.get(path);
      return route.fulfill({
        status: photo ? 200 : 404,
        headers,
        contentType: "image/webp",
        body: photo ?? Buffer.alloc(0),
      });
    }
    if (method === "POST") {
      assert.equal(account?.role, "supplier");
      assert.equal(listing?.brand_id, account.brand_id);
      assert(["draft", "rejected"].includes(listing.status));
      const form = await new Request(request.url(), {
        method,
        headers: request.headers(),
        body: request.postDataBuffer(),
      }).formData();
      const file = form.get("");
      assert.equal(file.type, "image/webp");
      assert(file.size <= 2 * 1024 * 1024);
      assert(!photos.has(path), "Uploads must not overwrite photos");
      photos.set(path, Buffer.from(await file.arrayBuffer()));
      return reply({ Key: key, Id: "test-photo" });
    }
    if (method === "DELETE") {
      for (const name of request.postDataJSON().prefixes) {
        assert(
          !listings.some((item) =>
            item.images?.some((image) => image.path === name),
          ),
          "Detach before deleting",
        );
        photos.delete(name);
      }
      return reply([]);
    }
  }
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
  if (url.pathname === "/rest/v1/marketplace_listing_changes") return reply([]);
  const single = (row) =>
    request.headers().accept?.includes("vnd.pgrst.object")
      ? reply(row)
      : reply(row ? [row] : []);
  if (
    [
      "/rest/v1/marketplace_support_cases",
      "/rest/v1/rpc/create_support_case",
      "/rest/v1/rpc/advance_support_case",
    ].includes(url.pathname)
  )
    return supportDouble.handle({
      request,
      url,
      method,
      account,
      reply,
      single,
      deliveries,
    });
  if (url.pathname === "/rest/v1/marketplace_delivery_requests") {
    assert(account, "Delivery requests require Auth");
    assert.equal(method, "GET");
    if (operationsReadFailure)
      return reply(
        { code: "42501", message: "Test delivery read denied" },
        403,
      );
    return reply(
      deliveries.filter(
        (row) =>
          row.buyer_id === account.user_id ||
          account.role === "admin" ||
          (account.role === "supplier" && account.brand_id === row.brand_id),
      ),
    );
  }
  if (url.pathname === "/rest/v1/rpc/create_delivery_request") {
    assert(account);
    assert.equal(method, "POST");
    const body = request.postDataJSON();
    if (deliveries.some((row) => row.id === body.p_id))
      return reply({ code: "23505", message: "Request exists" }, 409);
    const items = body.p_items.map((line) => {
      const listing = listings.find(
        (row) =>
          row.id === line.productId &&
          row.brand_id === body.p_brand_id &&
          row.status === "published",
      );
      assert(listing);
      const variant = listing.variants.find((row) => row.id === line.variantId);
      assert(variant && variant.stock >= line.quantity);
      return {
        productId: listing.id,
        variantId: variant.id,
        quantity: line.quantity,
        productName: listing.name,
        variantLabel: variant.label,
        sku: variant.sku,
        unitPriceUsd: variant.priceUsd,
        lineTotalUsd: Math.round(variant.priceUsd * line.quantity * 100) / 100,
      };
    });
    const at = new Date().toISOString();
    const row = {
      id: body.p_id,
      buyer_id: account.user_id,
      brand_id: body.p_brand_id,
      buyer_name: body.p_buyer_name,
      country: body.p_country,
      city: body.p_city,
      postal_code: body.p_postal_code,
      items,
      items_subtotal_usd: items.reduce(
        (sum, line) => sum + line.lineTotalUsd,
        0,
      ),
      commission_rate: body.p_commission_rate,
      shipping_usd: null,
      carrier: "",
      eta_min_days: null,
      eta_max_days: null,
      valid_days: 0,
      duties_note: "",
      supplier_note: "",
      expires_at: null,
      tracking_carrier: "",
      tracking_number: "",
      status: "requested",
      revision: 1,
      created_at: at,
      updated_at: at,
      simulation: true,
      history: [{ action: "request", status: "requested", actor: "buyer", at }],
    };
    deliveries.push(row);
    return single(row);
  }
  if (url.pathname === "/rest/v1/rpc/advance_delivery_request") {
    assert(account);
    const body = request.postDataJSON();
    const row = deliveries.find((row) => row.id === body.p_id);
    assert(row);
    if (row.revision !== body.p_revision)
      return reply(
        {
          code: "P0001",
          message: "This request changed. Refresh before trying again.",
        },
        400,
      );
    const data = body.p_data;
    let actor = "buyer";
    if (body.p_action === "quote") {
      assert.equal(account.role, "supplier");
      assert.equal(account.brand_id, row.brand_id);
      assert(["requested", "quoted"].includes(row.status));
      actor = "supplier";
      Object.assign(row, {
        shipping_usd: data.shippingUsd,
        carrier: data.carrier,
        eta_min_days: data.etaMinDays,
        eta_max_days: data.etaMaxDays,
        valid_days: data.validDays,
        duties_note: data.dutiesNote,
        supplier_note: data.note,
        expires_at: new Date(
          Date.now() + data.validDays * 86400000,
        ).toISOString(),
        status: "quoted",
      });
    } else if (body.p_action === "accept") {
      assert.equal(account.user_id, row.buyer_id);
      assert.equal(row.status, "quoted");
      assert(Date.parse(row.expires_at) > Date.now());
      row.status = "accepted";
    } else if (body.p_action === "ship") {
      assert.equal(account.role, "supplier");
      assert.equal(account.brand_id, row.brand_id);
      assert.equal(row.status, "accepted");
      actor = "supplier";
      Object.assign(row, {
        tracking_carrier: data.carrier,
        tracking_number: data.trackingNumber,
        status: "shipped",
      });
    } else if (body.p_action === "receive") {
      assert.equal(account.user_id, row.buyer_id);
      assert.equal(row.status, "shipped");
      row.status = "delivered";
    } else throw new Error("Unexpected connected delivery test action");
    row.revision++;
    row.updated_at = new Date().toISOString();
    row.history.push({
      action: body.p_action,
      status: row.status,
      actor,
      at: row.updated_at,
    });
    if (deliveryFault === "lost_accept" && body.p_action === "accept") {
      deliveryFault = null;
      return reply({ message: "Test lost acknowledgement" }, 503);
    }
    return single(row);
  }
  if (url.pathname === "/rest/v1/marketplace_brands") return reply(brands);
  if (url.pathname === "/rest/v1/marketplace_supplier_applications") {
    if (method === "GET")
      return reply(
        applications.filter(
          (item) =>
            account?.role === "admin" || item.user_id === account?.user_id,
        ),
      );
    const input = request.postDataJSON();
    if (method === "POST") {
      assert(account && !account.role);
      assert.equal(input.user_id, account.user_id);
      assert(!applications.some((item) => item.user_id === account.user_id));
      const now = new Date().toISOString();
      const row = {
        ...input,
        status: "pending",
        revision: 1,
        created_at: now,
        updated_at: now,
        reviewed_at: null,
        review_note: "",
        brand_id: null,
      };
      applications.push(row);
      return single(row);
    }
    const id = url.searchParams.get("id")?.replace("eq.", "");
    const revision = Number(
      url.searchParams.get("revision")?.replace("eq.", ""),
    );
    const row = applications.find(
      (item) =>
        item.id === id &&
        item.user_id === account?.user_id &&
        item.status === "rejected" &&
        item.revision === revision,
    );
    if (!row) return reply([]);
    Object.assign(row, input, {
      revision: row.revision + 1,
      review_note: "",
      reviewed_at: null,
    });
    return single(row);
  }
  if (url.pathname === "/rest/v1/rpc/review_supplier_application") {
    assert.equal(account?.role, "admin");
    const input = request.postDataJSON();
    const row = applications.find(
      (item) =>
        item.id === input.p_application_id &&
        item.revision === input.p_expected_revision &&
        item.status === "pending",
    );
    assert(row);
    if (input.p_decision === "approved") {
      assert(
        !brands.some(
          (brand) => brand.name.toLowerCase() === row.brand_name.toLowerCase(),
        ),
      );
      row.brand_id = "brand-" + row.id;
      brands.push({
        id: row.brand_id,
        slug:
          row.brand_name
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 72) +
          "-" +
          row.id,
        name: row.brand_name,
        tagline: row.tagline,
        origin: row.origin,
        description: row.description,
        website: row.website,
        accent: row.accent,
      });
      const owner = accounts.find((item) => item.user_id === row.user_id);
      Object.assign(owner, {
        role: "supplier",
        brand_id: row.brand_id,
        name: row.contact_name,
      });
    }
    Object.assign(row, {
      status: input.p_decision,
      revision: row.revision + 1,
      review_note: input.p_review_note,
      reviewed_at: new Date().toISOString(),
    });
    return single(row);
  }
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
      const batch = Array.isArray(input);
      const entries = batch ? input : [input];
      for (const entry of entries) {
        assert.equal(entry.brand_id, account.brand_id);
        assert(
          !entry.status || entry.status === "draft",
          "Imports cannot self-publish",
        );
      }
      if (batch) {
        importRequests += 1;
        assert(entries.length > 0 && entries.length <= 25);
        if (importFault === "reject") {
          importFault = null;
          return reply(
            { message: "Test service unavailable", code: "XX000" },
            503,
          );
        }
      }
      if (
        entries.some((entry) =>
          listings.some((listing) => listing.id === entry.id),
        )
      )
        return reply(
          { message: "Duplicate import identity", code: "23505" },
          409,
        );
      const now = new Date().toISOString();
      const rows = entries.map((entry) => ({
        images: [],
        ...entry,
        status: "draft",
        revision: 1,
        created_at: now,
        updated_at: now,
        submitted_at: null,
        reviewed_at: null,
      }));
      listings.push(...rows);
      if (batch && importFault === "lost-response") {
        importFault = null;
        // Simulate a committed transaction whose acknowledgement never reaches the client.
        return reply(
          { message: "Test acknowledgement unavailable", code: "XX000" },
          503,
        );
      }
      return batch ? reply(rows) : single(rows[0]);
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

  // Binary photos are resized and stored separately from listing metadata.
  const png = Buffer.from(
    await supplier.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 2000;
      canvas.height = 1000;
      const context = canvas.getContext("2d");
      context.fillStyle = "#9A1C23";
      context.fillRect(0, 0, 2000, 1000);
      return canvas.toDataURL("image/png").split(",")[1];
    }),
    "base64",
  );
  await supplier.getByTestId("photo-upload").setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("<svg></svg>"),
  });
  await supplier
    .getByRole("alert")
    .filter({ hasText: "Choose a JPEG" })
    .waitFor();
  await supplier
    .getByTestId("photo-upload")
    .setInputFiles({ name: "gloves.png", mimeType: "image/png", buffer: png });
  await supplier
    .getByTestId("listing-feedback")
    .filter({ hasText: "Photos saved." })
    .waitFor();
  await supplier.waitForFunction(
    () => document.querySelector(".photo-editor img")?.naturalWidth === 1600,
  );
  await supplier.getByTestId("photo-upload").setInputFiles({
    name: "gloves-back.png",
    mimeType: "image/png",
    buffer: png,
  });
  await supplier
    .getByRole("button", { name: "Set photo 2 as cover" })
    .waitFor();
  const originalCover = listings[0].images[0].path;
  const newCover = listings[0].images[1].path;
  await supplier.getByRole("button", { name: "Set photo 2 as cover" }).click();
  await supplier.waitForFunction(
    (path) => document.querySelector(".photo-editor img")?.src.includes(path),
    newCover,
  );
  assert.notEqual(listings[0].images[0].path, originalCover);
  await supplier.getByRole("button", { name: "Remove photo 2" }).click();
  await supplier
    .getByRole("button", { name: "Remove photo 2" })
    .waitFor({ state: "detached" });
  assert.equal(photos.size, 1, "Removed photo must be detached and cleaned up");
  await supplier.reload({ waitUntil: "networkidle" });
  await supplier.waitForFunction(
    () => document.querySelector(".photo-editor img")?.naturalWidth === 1600,
  );
  await supplier
    .getByTestId("photo-upload")
    .setInputFiles({ name: "detail.png", mimeType: "image/png", buffer: png });
  await supplier
    .getByRole("button", { name: "Set photo 2 as cover" })
    .waitFor();
  const firstVariant = supplier.getByTestId("variant-row").first();
  await firstVariant.getByLabel("Price (USD)").fill("91.25");
  await firstVariant.getByLabel("SKU", { exact: true }).fill("FGM-CUSTOM-12");
  await firstVariant.getByLabel("Stock", { exact: true }).fill("2");
  await supplier
    .getByRole("button", { name: "Add variant", exact: true })
    .click();
  const extraVariant = supplier.getByTestId("variant-row").last();
  await extraVariant.getByLabel("Label", { exact: true }).fill("18 oz");
  await extraVariant.getByLabel("SKU", { exact: true }).fill("FGM-CUSTOM-18");
  await extraVariant.getByLabel("Price (USD)").fill("97.50");
  await extraVariant.getByLabel("Stock", { exact: true }).fill("1");
  await supplier
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await supplier
    .getByTestId("listing-feedback")
    .filter({ hasText: "Draft saved." })
    .waitFor();
  assert.equal(listings[0].variants.length, 4);
  assert.equal(listings[0].variants[0].priceUsd, 91.25);
  assert.equal(listings[0].variants[0].stock, 2);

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
  await admin.getByText("Review product details", { exact: true }).click();
  await admin.waitForFunction(
    () => document.querySelector(".review-details img")?.naturalWidth === 1600,
  );
  await admin.getByText(/FGM-CUSTOM-12/).waitFor();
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
  await shopper.waitForFunction(
    () => document.querySelector(".product-gallery img")?.naturalWidth === 1600,
  );
  const secondPhoto = listings[0].images[1].path;
  await shopper
    .getByRole("button", { name: "View photo 2", exact: true })
    .click();
  assert.equal(
    await shopper
      .getByRole("button", { name: "View photo 2", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  await shopper.waitForFunction(
    (path) =>
      document.querySelector(".product-photo--hero img")?.src.includes(path),
    secondPhoto,
  );
  await shopper.getByRole("button", { name: /12 oz/ }).click();
  await shopper.getByLabel("Quantity", { exact: true }).fill("3");
  assert(
    await shopper.getByRole("button", { name: /Add to cart/ }).isDisabled(),
    "Cannot exceed stock",
  );
  await shopper.getByLabel("Quantity", { exact: true }).fill("1");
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
  await shopper.getByRole("button", { name: /Add to cart/ }).click();
  assert.equal(await shopper.locator(".cart-count").innerText(), "2");
  assert(
    await shopper.getByRole("button", {
      name: "All stock is in your cart", exact: true,
    }).isDisabled(),
    "Cart cannot accumulate above stock",
  );
  await supplier.goto(listingUrl, { waitUntil: "networkidle" });
  assert(
    await supplier
      .getByTestId("variant-row")
      .first()
      .getByLabel("Price (USD)")
      .isDisabled(),
    "Published price stays locked",
  );
  await supplier
    .getByTestId("variant-row")
    .first()
    .getByLabel("Stock", { exact: true })
    .fill("0");
  await supplier
    .getByRole("button", { name: "Save stock", exact: true })
    .click();
  await supplier
    .getByTestId("listing-feedback")
    .filter({ hasText: "Stock saved." })
    .waitFor();
  await shopper.reload({ waitUntil: "networkidle" });
  await shopper.getByRole("button", { name: /12 oz/ }).click();
  assert(
    await shopper
      .getByRole("button", { name: "Out of stock", exact: true })
      .isDisabled(),
  );
  await shopper.goto(base + "/cart", { waitUntil: "networkidle" });
  await shopper
    .getByRole("alert")
    .filter({ hasText: "Stock has changed" })
    .waitFor();
  assert(
    await shopper
      .getByRole("button", { name: "Place simulated order", exact: true })
      .isDisabled(),
    "Stale cart cannot order unavailable stock",
  );
  await supplier.goto(base + "/supplier", { waitUntil: "networkidle" });
  await supplier.getByRole("button", { name: "Sign out", exact: true }).click();
  await supplier
    .getByRole("heading", { name: "Sign in required", exact: true })
    .waitFor();
  // A newly registered applicant earns access only after a separate admin review.
  const applicant = await pageFor(null, 375);
  await applicant.goto(base + "/sell", { waitUntil: "networkidle" });
  await applicant
    .getByLabel("Email", { exact: true })
    .fill("new-supplier@example.test");
  await applicant
    .getByLabel("Password", { exact: true })
    .fill("test-only-password");
  await applicant
    .getByLabel("Confirm password", { exact: true })
    .fill("test-only-password");
  await applicant
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await applicant
    .getByRole("status")
    .filter({ hasText: "Check your email" })
    .waitFor();
  assert.equal(
    await applicant.getByTestId("supplier-application-form").count(),
    0,
    "Email-confirmation response must not grant supplier access",
  );
  const newUser = accounts.find(
    (item) => item.email === "new-supplier@example.test",
  );
  newUser.confirmed = true; // Test fixture simulates a confirmed mailbox; no real email service is called.
  await applicant.goto(base + "/portal", { waitUntil: "networkidle" });
  await applicant.getByLabel("Email", { exact: true }).fill(newUser.email);
  await applicant
    .getByLabel("Password", { exact: true })
    .fill("test-only-password");
  await applicant.getByRole("button", { name: "Sign in", exact: true }).click();
  await applicant
    .getByRole("link", { name: "Apply to sell", exact: true })
    .click();
  await applicant
    .getByLabel("Brand name", { exact: true })
    .fill("Connected Grappling Co.");
  await applicant
    .getByLabel("Tagline", { exact: true })
    .fill("Equipment for every discipline");
  await applicant
    .getByLabel("Based in", { exact: true })
    .fill("Bangkok, Thailand");
  await applicant
    .getByLabel("Brand description", { exact: true })
    .fill("Grappling apparel and combat sports equipment.");
  await applicant
    .getByLabel("Website (optional)", { exact: true })
    .fill("https://example.test/");
  await applicant
    .getByLabel("Contact name", { exact: true })
    .fill("Private Brand Contact");
  await applicant
    .getByLabel("Business email", { exact: true })
    .fill("private-contact@example.test");
  await applicant
    .getByLabel("I am authorized to represent this brand.")
    .check();
  assert(
    await applicant.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Mobile application form fits the viewport",
  );
  await applicant
    .getByRole("button", { name: "Submit application", exact: true })
    .click();
  await applicant.getByTestId("application-pending").waitFor();
  await applicant.reload({ waitUntil: "networkidle" });
  await applicant.getByTestId("application-pending").waitFor();
  await applicant.goto(base + "/supplier", { waitUntil: "networkidle" });
  await applicant
    .getByRole("heading", { name: "Marketplace access pending", exact: true })
    .waitFor();
  await shopper.goto(base + "/brands", { waitUntil: "networkidle" });
  assert.equal(
    await shopper.getByRole("link", { name: /Connected Grappling Co/ }).count(),
    0,
    "Pending application must not publish a brand",
  );
  await admin.reload({ waitUntil: "networkidle" });
  let applicationReview = admin
    .getByTestId("application-review")
    .filter({ hasText: "Connected Grappling Co." });
  await applicationReview
    .getByLabel("Review note", { exact: true })
    .fill("Please describe your product range.");
  await applicationReview
    .getByRole("button", { name: "Request changes", exact: true })
    .click();
  await applicationReview.waitFor({ state: "detached" });
  await applicant.goto(base + "/sell", { waitUntil: "networkidle" });
  await applicant
    .getByTestId("application-feedback")
    .filter({ hasText: "Please describe" })
    .waitFor();
  await applicant
    .getByLabel("Brand description", { exact: true })
    .fill("Gloves, training shorts and grappling apparel.");
  await applicant
    .getByRole("button", { name: "Resubmit application", exact: true })
    .click();
  await applicant.getByTestId("application-pending").waitFor();
  await admin.reload({ waitUntil: "networkidle" });
  applicationReview = admin
    .getByTestId("application-review")
    .filter({ hasText: "Connected Grappling Co." });
  await applicationReview
    .getByRole("button", { name: "Approve supplier", exact: true })
    .click();
  await applicationReview.waitFor({ state: "detached" });
  await applicant.reload({ waitUntil: "networkidle" });
  await applicant
    .getByRole("heading", { name: "Your workspace is ready", exact: true })
    .waitFor();
  const createdBrand = brands.find(
    (brand) => brand.name === "Connected Grappling Co.",
  );
  await shopper.goto(base + "/brands/" + createdBrand.slug, {
    waitUntil: "networkidle",
  });
  await shopper
    .getByRole("heading", { name: createdBrand.name, exact: true })
    .waitFor();
  assert(
    !(await shopper.locator("body").innerText()).includes(
      "private-contact@example.test",
    ),
    "Public profile hides application contacts",
  );
  assert.equal(
    await shopper
      .getByRole("link", { name: "Visit brand website", exact: true })
      .getAttribute("href"),
    "https://example.test/",
  );
  await applicant.goto(base + "/supplier", { waitUntil: "networkidle" });
  await applicant
    .getByRole("link", { name: "New product draft", exact: true })
    .click();
  await applicant
    .getByLabel("Product name", { exact: true })
    .fill("New brand training gi");
  await applicant.getByLabel("Category", { exact: true }).selectOption("gis");
  await applicant
    .getByRole("button", { name: "Save draft", exact: true })
    .click();
  await applicant
    .getByTestId("listing-status")
    .filter({ hasText: "Draft" })
    .waitFor();
  await applicant
    .getByRole("button", { name: "Submit for review", exact: true })
    .click();
  await applicant
    .getByTestId("listing-status")
    .filter({ hasText: "Pending review" })
    .waitFor();
  await admin.reload({ waitUntil: "networkidle" });
  await admin.getByRole("button", { name: "Approve", exact: true }).click();
  await admin
    .locator(".listing-table li")
    .filter({ hasText: "New brand training gi" })
    .filter({ hasText: "Published" })
    .waitFor();
  await shopper.goto(base + "/catalog?brand=" + createdBrand.slug, {
    waitUntil: "networkidle",
  });
  await shopper
    .getByRole("link", { name: "New brand training gi", exact: true })
    .click();
  await shopper.getByRole("button", { name: /^A2/ }).click();
  await shopper.getByRole("button", { name: /Add to cart/ }).click();
  await shopper.goto(base + "/cart", { waitUntil: "networkidle" });
  const newBrandCart = shopper
    .locator(".brand-cart")
    .filter({ hasText: createdBrand.name });
  await newBrandCart
    .getByRole("button", { name: "Place simulated order", exact: true })
    .click();
  await shopper.waitForURL("**/order/**");
  assert(
    (await shopper.locator("body").innerText()).includes(createdBrand.name),
    "New brand completes the simulated purchase flow",
  );
  // Bulk imports remain drafts, reject duplicate keys and recover from uncertain results.
  const importCsv = await readFile(
    new URL("../public/templates/fgm-catalog-template.csv", import.meta.url),
    "utf8",
  );
  await applicant.goto(base + "/supplier/import", { waitUntil: "networkidle" });
  async function previewImport(text) {
    await applicant.getByLabel("CSV content", { exact: true }).fill(text);
    await applicant
      .getByRole("button", { name: "Preview import", exact: true })
      .click();
    await applicant
      .getByRole("heading", { name: "Review your import", exact: true })
      .waitFor();
  }
  const beforeImport = listings.length;
  await previewImport(importCsv);
  await applicant
    .getByText("2 products · 3 variants · Prices in USD", { exact: true })
    .waitFor();
  importFault = "reject";
  await applicant
    .getByRole("button", { name: "Create 2 drafts", exact: true })
    .click();
  await applicant
    .getByRole("alert")
    .filter({ hasText: "Import could not be confirmed" })
    .waitFor();
  assert.equal(
    listings.length,
    beforeImport,
    "Rejected batch must not add any drafts",
  );
  assert.equal(importRequests, 1);
  await applicant
    .getByRole("button", { name: "Create 2 drafts", exact: true })
    .click();
  await applicant
    .getByRole("heading", { name: "2 drafts created", exact: true })
    .waitFor();
  assert.equal(importRequests, 2);
  const imported = listings.slice(beforeImport);
  assert.equal(imported.length, 2);
  assert(
    imported.every(
      (row) => row.status === "draft" && row.brand_id === createdBrand.id,
    ),
  );
  await shopper.goto(base + "/catalog?brand=" + createdBrand.slug, {
    waitUntil: "networkidle",
  });
  assert.equal(
    await shopper
      .getByRole("link", { name: "Sample Training Gloves", exact: true })
      .count(),
    0,
  );
  await applicant.goto(base + "/supplier/import", { waitUntil: "networkidle" });
  await previewImport(importCsv);
  await applicant
    .getByRole("alert")
    .filter({ hasText: "already imported" })
    .waitFor();
  assert.equal(
    await applicant
      .getByRole("button", { name: "Create 2 drafts", exact: true })
      .count(),
    0,
  );
  assert.equal(
    importRequests,
    2,
    "Known duplicates must be blocked before another API write",
  );

  const uncertainCsv = importCsv
    .replaceAll("sample-gloves,", "uncertain-gloves,")
    .replaceAll("sample-gi,", "uncertain-gi,")
    .replaceAll("FGM-SAMPLE-", "UNCERTAIN-");
  await previewImport(uncertainCsv);
  await applicant
    .getByText("2 products · 3 variants · Prices in USD", { exact: true })
    .waitFor();
  importFault = "lost-response";
  await applicant
    .getByRole("button", { name: "Create 2 drafts", exact: true })
    .click();
  await applicant
    .getByRole("alert")
    .filter({ hasText: "Import could not be confirmed" })
    .waitFor();
  assert.equal(listings.length, beforeImport + 4);
  await applicant
    .getByRole("button", { name: "Create 2 drafts", exact: true })
    .click();
  await applicant
    .getByRole("alert")
    .filter({ hasText: "No new drafts were saved" })
    .waitFor();
  assert.equal(
    listings.length,
    beforeImport + 4,
    "Retry after a lost acknowledgement cannot duplicate drafts",
  );
  await applicant.reload({ waitUntil: "networkidle" });
  await previewImport(uncertainCsv);
  await applicant
    .getByRole("alert")
    .filter({ hasText: "already imported" })
    .waitFor();
  const isolatedSupplier = await pageFor(accounts[1]);
  await isolatedSupplier.goto(base + "/supplier/products/" + imported[0].id, {
    waitUntil: "networkidle",
  });
  await isolatedSupplier
    .getByRole("heading", { name: "Listing not found", exact: true })
    .waitFor();

  // Buyer Auth has no marketplace role. The real client uses private delivery
  // RPCs; PostgreSQL RLS and column grants are covered in the database suite.
  const buyerPage = await pageFor(null, 375);
  await buyerPage.goto(base + "/catalog?brand=" + createdBrand.slug, {
    waitUntil: "networkidle",
  });
  await buyerPage
    .getByRole("link", { name: "New brand training gi", exact: true })
    .click();
  await buyerPage.getByRole("button", { name: /^A2/ }).click();
  await buyerPage.getByRole("button", { name: /Add to cart/ }).click();
  await buyerPage.goto(base + "/cart", { waitUntil: "networkidle" });
  await buyerPage
    .getByRole("link", { name: "Request demo shipping quote", exact: true })
    .click();
  await buyerPage
    .getByRole("link", { name: "Continue to buyer account", exact: true })
    .click();
  await buyerPage.getByLabel("Email", { exact: true }).fill(accounts[3].email);
  await buyerPage
    .getByLabel("Password", { exact: true })
    .fill("test-only-password");
  await buyerPage
    .getByRole("button", { name: "Sign in as buyer", exact: true })
    .click();
  await buyerPage.waitForURL("**/requests/new?**");
  await buyerPage.getByLabel("Buyer name", { exact: true }).fill("Demo Buyer");
  await buyerPage.getByLabel("Country", { exact: true }).fill("Canada");
  await buyerPage.getByLabel("City", { exact: true }).fill("Toronto");
  await buyerPage
    .getByRole("button", { name: "Request demo shipping quote", exact: true })
    .click();
  await buyerPage
    .getByRole("status")
    .filter({ hasText: "Awaiting supplier" })
    .waitFor();
  const requestPath = new URL(buyerPage.url()).pathname;
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].buyer_id, accounts[3].user_id);
  assert.equal(accounts[3].role, null);
  await isolatedSupplier.goto(base + requestPath, { waitUntil: "networkidle" });
  await isolatedSupplier
    .getByRole("heading", { name: "Request unavailable", exact: true })
    .waitFor();
  await admin.goto(base + requestPath, { waitUntil: "networkidle" });
  assert.equal(
    await admin
      .getByRole("button", { name: "Save demo quote", exact: true })
      .count(),
    0,
  );
  assert.equal(
    await admin
      .getByRole("button", { name: "Accept demo quote", exact: true })
      .count(),
    0,
  );
  await applicant.goto(base + "/supplier/requests", {
    waitUntil: "networkidle",
  });
  await applicant
    .getByRole("link", { name: "View request", exact: true })
    .click();
  await applicant
    .getByLabel("Shipping price (USD)", { exact: true })
    .fill("32.50");
  await applicant
    .getByLabel("Carrier / service", { exact: true })
    .fill("Demo Express");
  await applicant
    .getByLabel("Import charges / duties note", { exact: true })
    .fill("Sample quote; duties excluded.");
  await applicant
    .getByRole("button", { name: "Save demo quote", exact: true })
    .click();
  await applicant
    .getByRole("status")
    .filter({ hasText: "Quote available" })
    .waitFor();
  await buyerPage.reload({ waitUntil: "networkidle" });
  await buyerPage
    .getByRole("button", { name: "Accept demo quote", exact: true })
    .click();
  deliveryFault = "lost_accept";
  await buyerPage
    .getByRole("button", { name: "Confirm demo action", exact: true })
    .click();
  await buyerPage
    .getByRole("alert")
    .filter({
      hasText: /This change could not be confirmed|This request changed/,
    })
    .waitFor();
  assert.equal(deliveries[0].status, "accepted");
  assert.equal(
    deliveries[0].revision,
    3,
    "Lost acknowledgement must not replay acceptance",
  );
  await buyerPage
    .getByRole("button", { name: "Refresh requests", exact: true })
    .click();
  await buyerPage
    .getByRole("status")
    .filter({ hasText: "Demo order confirmed" })
    .waitFor();
  assert.equal(
    await buyerPage
      .getByRole("button", { name: "Accept demo quote", exact: true })
      .count(),
    0,
  );
  assert.equal(deliveries.length, 1);
  const gi = listings.find((row) => row.name === "New brand training gi");
  assert.equal(
    gi.variants[0].stock,
    10,
    "Quote acceptance does not deduct inventory",
  );
  await applicant.goto(base + requestPath, { waitUntil: "networkidle" });
  await applicant
    .getByLabel("Demo tracking reference", { exact: true })
    .fill("FGM-DEMO-CONNECTED");
  await applicant
    .getByRole("button", { name: "Record demo shipment", exact: true })
    .click();
  await applicant
    .getByRole("status")
    .filter({ hasText: "Demo shipment recorded" })
    .waitFor();
  await buyerPage.reload({ waitUntil: "networkidle" });
  await buyerPage
    .getByRole("button", { name: "Mark demo order received", exact: true })
    .click();
  await buyerPage
    .getByRole("button", { name: "Confirm demo action", exact: true })
    .click();
  await buyerPage
    .getByRole("status")
    .filter({ hasText: "Marked received" })
    .waitFor();
  assert.equal(await buyerPage.locator(".delivery-history li").count(), 5);
  assert.equal(deliveries[0].simulation, true);
  assert(
    await buyerPage.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Connected delivery detail fits mobile",
  );
  await verifyConnectedSupport({
    buyer: buyerPage,
    supplier: applicant,
    other: isolatedSupplier,
    admin,
    base,
    requestPath,
    supportDouble,
    deliveries,
    listings,
  });
  await verifyConnectedOperations({
    admin,
    supplier: applicant,
    other: isolatedSupplier,
    base,
    order: deliveries[0],
    brandId: createdBrand.id,
    setReadFailure: (value) => {
      operationsReadFailure = value;
    },
    writeCount: () => dataWrites,
  });
  await buyerPage.goto(base + "/account", { waitUntil: "networkidle" });
  await buyerPage
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
  await buyerPage
    .getByRole("button", { name: "New here? Create an account", exact: true })
    .click();
  await buyerPage
    .getByLabel("Email", { exact: true })
    .fill("new-buyer@example.test");
  await buyerPage
    .getByLabel("Password", { exact: true })
    .fill("test-only-password");
  await buyerPage
    .getByLabel("Confirm password", { exact: true })
    .fill("test-only-password");
  await buyerPage
    .getByRole("button", { name: "Create buyer account", exact: true })
    .click();
  await buyerPage
    .getByRole("status")
    .filter({ hasText: "Check your email" })
    .waitFor();
  await buyerPage.goto(base + "/requests", { waitUntil: "networkidle" });
  await buyerPage
    .getByRole("heading", { name: "Your private requests", exact: true })
    .waitFor();
  assert.equal(
    await buyerPage.getByText("FGM-DEMO-CONNECTED", { exact: true }).count(),
    0,
    "Signing out clears private request views",
  );
  await buyerPage.goto(base + "/support", { waitUntil: "networkidle" });
  await buyerPage
    .getByRole("heading", { name: "Your private requests", exact: true })
    .waitFor();
  assert.equal(
    await buyerPage
      .getByText("FGM-CONNECTED-DEMO-RETURN", { exact: true })
      .count(),
    0,
    "Signing out hides private support views",
  );

  assert.deepEqual(
    pageErrors,
    [],
    "Connected pages must not raise runtime errors",
  );
  console.log(
    "CONNECTED PORTAL PASSED — independent role contexts, photos, stock, onboarding, checkout, CSV failure/retries, buyer Auth, private quotes, lost acceptance acknowledgement, demo tracking and receipt",
  );
} catch (error) {
  console.error("CONNECTED PORTAL FAILED", error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
