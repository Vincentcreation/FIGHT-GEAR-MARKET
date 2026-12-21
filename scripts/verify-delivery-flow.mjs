import assert from "node:assert/strict";
import { chromium } from "playwright";
import { verifyDemoSupport } from "./lib/verify-demo-support.mjs";
import { verifyDemoOperations } from "./lib/verify-operations.mjs";

const base = process.env.BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 375, height: 900 } });
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const go = (path) => page.goto(base + path, { waitUntil: "networkidle" });
const button = (name) => page.getByRole("button", { name, exact: true });
async function chooseSupplier(brand = "Nak Muay Forge") {
  await go("/portal");
  await page
    .getByRole("button", { name: new RegExp(brand + " supplier", "i") })
    .click();
  await page.waitForURL("**/supplier");
}
async function buyer() {
  await go("/account");
  await button("Sign out").click();
  await button("Use buyer demo").click();
  await page.waitForURL("**/requests");
}
async function noOverflow() {
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "No horizontal overflow in delivery workspace",
  );
}

try {
  await go("/products/nak-muay-forge-cotton-wraps");
  await page.locator(".variant-option", { hasText: "4.5 m" }).click();
  await page.getByRole("button", { name: /Add to cart/ }).click();
  await go("/cart");
  await page
    .getByRole("link", { name: "Request demo shipping quote", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Continue to buyer account", exact: true })
    .click();
  await button("Use buyer demo").click();
  await page.waitForURL("**/requests/new?**");
  await page.getByLabel("Buyer name", { exact: true }).fill("Demo Fighter");
  await page.getByLabel("Country", { exact: true }).fill("Canada");
  await page.getByLabel("City", { exact: true }).fill("Toronto");
  await noOverflow();
  await button("Request demo shipping quote").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Awaiting supplier" })
    .waitFor();
  const requestPath = new URL(page.url()).pathname;
  await noOverflow();
  assert.equal(await button("Accept demo quote").count(), 0);
  await chooseSupplier("Siam Strike Co.");
  await go(requestPath);
  await page
    .getByRole("heading", { name: "Request unavailable", exact: true })
    .waitFor();
  await chooseSupplier();
  await go("/supplier/requests");
  await page.getByRole("link", { name: "View request", exact: true }).click();
  await page.getByLabel("Shipping price (USD)", { exact: true }).fill("24.50");
  await page
    .getByLabel("Carrier / service", { exact: true })
    .fill("Demo Express");
  await page
    .getByLabel("Import charges / duties note", { exact: true })
    .fill("Sample quote; import charges excluded.");
  await noOverflow();
  await button("Save demo quote").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Quote available" })
    .waitFor();
  assert.equal(await button("Accept demo quote").count(), 0);
  await buyer();
  await page.getByRole("link", { name: "View request", exact: true }).click();
  await button("Accept demo quote").click();
  await button("Confirm demo action").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Demo order confirmed" })
    .waitFor();
  await go("/cart");
  assert(
    await page.getByText("Forge Cotton Wraps", { exact: true }).isVisible(),
    "Quote acceptance preserves the cart",
  );
  await chooseSupplier();
  await go(requestPath);
  await page
    .getByLabel("Demo tracking reference", { exact: true })
    .fill("FGM-DEMO-375");
  await button("Record demo shipment").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Demo shipment recorded" })
    .waitFor();
  await noOverflow();
  await buyer();
  await go(requestPath);
  await button("Mark demo order received").click();
  await button("Confirm demo action").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Marked received" })
    .waitFor();
  assert.equal(await page.locator(".delivery-history li").count(), 5);
  assert(await page.getByText("FGM-DEMO-375", { exact: true }).isVisible());
  await page.reload({ waitUntil: "networkidle" });
  await page
    .getByRole("status")
    .filter({ hasText: "Marked received" })
    .waitFor();
  await noOverflow();
  await verifyDemoSupport({
    page,
    base,
    requestPath,
    buyer,
    chooseSupplier,
    noOverflow,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await noOverflow();
  await go("/requests/new?brand=brand-nak-muay-forge");
  await page.getByLabel("Buyer name", { exact: true }).fill("Cancel Demo");
  await page.getByLabel("Country", { exact: true }).fill("Canada");
  await page.getByLabel("City", { exact: true }).fill("Toronto");
  await button("Request demo shipping quote").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Awaiting supplier" })
    .waitFor();
  await button("Cancel request").click();
  await button("Confirm demo action").click();
  await page.getByRole("status").filter({ hasText: "Cancelled" }).waitFor();
  await go("/portal");
  await page.getByRole("button", { name: /Marketplace Admin/i }).click();
  await go("/admin/requests");
  assert.equal(
    await page.getByRole("link", { name: "View request", exact: true }).count(),
    2,
  );
  await verifyDemoOperations({ page, base, chooseSupplier, noOverflow });
  assert.deepEqual(errors, []);
  console.log(
    "DELIVERY FLOW PASSED — 375/1440px, buyer, supplier isolation, quote, accept, demo tracking, receipt, persistence, cancel and admin read-only overview",
  );
} catch (error) {
  console.error("DELIVERY FLOW FAILED", error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
