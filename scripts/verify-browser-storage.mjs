import assert from "node:assert/strict";
import { chromium } from "playwright";
import { expect } from "playwright/test";
import path from "node:path";
import { ensureDir, resolveArtifactsDir } from "./lib/paths.mjs";

// CI-only browser regression checks against the runner's compiled demo app.
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const artifacts = ensureDir(resolveArtifactsDir());
const browser = await chromium.launch({ headless: true });
const failures = [];
try {
  for (const width of [375, 1440]) {
    for (const scenario of ["wrong-shape", "mixed", "quota", "blocked"]) {
      const context = await browser.newContext({ viewport: { width, height: 950 } });
      context.setDefaultTimeout(12000);
      await context.addInitScript(({ scenario }) => {
        if (!sessionStorage.getItem("storage-check-seeded")) {
          sessionStorage.setItem("storage-check-seeded", "1");
          const line = { productId: "p-nmf-classic-gloves", variantId: "v-nmf-g-10", quantity: 1 };
          const order = {
            id: "DEMO-CACHE", createdAt: "2026-12-24T12:00:00Z",
            brandId: "brand-nak-muay-forge", brandName: "Nak Muay Forge",
            buyerName: "Storage check", destination: "Canada", status: "simulated",
            items: [{ ...line, productName: "Frozen demo gloves", variantLabel: "10 oz",
              unitPriceUsd: 50, lineTotalUsd: 50 }],
            itemsSubtotalUsd: 50, shippingUsd: 18, commissionRate: 0.05,
            commissionUsd: 2.5, sellerPayoutUsd: 47.5,
          };
          localStorage.setItem("fgm-demo-cart", scenario === "wrong-shape" ? "null" : JSON.stringify(
            scenario === "mixed" ? [line, null, { ...line, quantity: "3" }, line] : [line],
          ));
          localStorage.setItem("fgm-demo-orders", scenario === "wrong-shape" ? "{}" : JSON.stringify(
            scenario === "mixed" ? [null, { ...order, items: null }, order] : [order],
          ));
        }
        if (scenario === "quota") {
          for (const method of ["setItem", "removeItem"]) {
            const original = Storage.prototype[method];
            Storage.prototype[method] = function (key, ...args) {
              if (key.startsWith("fgm-")) throw new DOMException("Fixture full", "QuotaExceededError");
              return original.call(this, key, ...args);
            };
          }
        }
        if (scenario === "blocked") Object.defineProperty(window, "localStorage", {
          get() { throw new DOMException("Fixture blocked", "SecurityError"); },
        });
      }, { scenario });
      const page = await context.newPage();
      page.on("pageerror", error => failures.push(`${width}/${scenario}: ${error.message}`));
      await page.goto(base + "/cart", { waitUntil: "networkidle" });
      if (scenario === "wrong-shape") {
        await expect(page.getByRole("heading", { name: "Cart is empty", exact: true })).toBeVisible();
        await expect(page.getByText(/Some saved cart or demo order data could not be loaded/)).toBeVisible();
        await page.goto(base + "/order/DEMO-CACHE", { waitUntil: "networkidle" });
        await expect(page.getByRole("heading", { name: "Order not found", exact: true })).toBeVisible();
      } else if (scenario === "mixed") {
        await expect(page.getByRole("spinbutton", { name: "Quantity for Forge Classic Gloves (10 oz)", exact: true })).toHaveValue("2");
        await expect(page.getByText(/Some saved cart or demo order data could not be loaded/)).toBeVisible();
        await page.reload({ waitUntil: "networkidle" });
        await expect(page.getByRole("spinbutton", { name: "Quantity for Forge Classic Gloves (10 oz)", exact: true })).toHaveValue("2");
        await expect(page.getByText(/Some saved cart or demo order data could not be loaded/)).toHaveCount(0);
        await page.goto(base + "/order/DEMO-CACHE", { waitUntil: "networkidle" });
        await expect(page.getByRole("heading", { name: "Order DEMO-CACHE", exact: true })).toBeVisible();
        await expect(page.getByText("Frozen demo gloves", { exact: true })).toBeVisible();
        await expect(page.getByText("$47.50", { exact: true })).toBeVisible();
      } else {
        await expect(page.getByRole("alert", { name: "Browser storage notice", exact: true })).toBeVisible();
        if (scenario === "quota") {
          await expect(page.getByRole("button", { name: "Place simulated order", exact: true })).toBeDisabled();
          assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fgm-demo-orders")).length), 1);
        }
        // A failed automatic save must not crash supplier/admin route hydration.
        await page.goto(base + "/portal", { waitUntil: "networkidle" });
        await page.getByRole("button", { name: /Nak Muay Forge supplier/i }).click();
        await expect(page.getByRole("heading", { name: "Nak Muay Forge", exact: true })).toBeVisible();
        await page.getByRole("link", { name: "Switch account", exact: true }).click();
        await page.getByRole("button", { name: /Marketplace Admin/i }).click();
        await expect(page.getByRole("heading", { name: "FGM dashboard", exact: true })).toBeVisible();
        await expect(page.getByRole("alert", { name: "Browser storage notice", exact: true })).toBeVisible();
        await page.goto(base + "/", { waitUntil: "networkidle" });
        const hero = page.getByRole("img", { name: "A fighter preparing for a training session", exact: true });
        await expect(hero).toBeVisible();
        assert(await hero.evaluate(image => image.complete && image.naturalWidth > 0));
        await page.screenshot({ path: path.join(artifacts, `storage-${scenario}-${width}.png`), fullPage: true });
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}/${scenario}: no horizontal overflow`);
      await context.close();
    }
  }
  assert.deepEqual(failures, [], "Storage recovery must not throw client runtime errors");
  console.log("BROWSER STORAGE PASSED — invalid cache recovery, preserved snapshots, quota/blocked-storage notices, safe checkout and supplier/admin access at 375/1440px");
} finally {
  await browser.close();
}
