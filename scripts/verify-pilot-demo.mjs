import assert from "node:assert/strict";
import { chromium } from "playwright";
import { expect } from "playwright/test";
import path from "node:path";
import { ensureDir, resolveArtifactsDir } from "./lib/paths.mjs";

// Disposable local-demo presentation checks; no external account or service.
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const artifactsDir = ensureDir(resolveArtifactsDir());
const browser = await chromium.launch({ headless: true });
const errors = [];
let activePage;
async function contextAt(width) {
  const context = await browser.newContext({
    viewport: { width, height: 950 },
  });
  context.setDefaultTimeout(12000);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  activePage = page;
  return { context, page };
}
async function fits(page, label) {
  const size = await page.evaluate(() => ({
    page: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert(size.content <= size.page, label + ": no global horizontal overflow");
}
try {
  const { page } = await contextAt(375);
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content", exact: true });
  assert(await skip.evaluate((element) => element === document.activeElement));
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.activeElement?.id === "main-content",
  );
  // An approved CSV listing without optional photos remains in the catalog but
  // does not displace a pictured product in the home's small featured selection.
  await page.evaluate(() => {
    localStorage.setItem(
      "fgm-portal-listings",
      JSON.stringify([
        {
          id: "pilot-photo-pending",
          slug: "pilot-photo-pending",
          brandId: "brand-nak-muay-forge",
          name: "Photo pending pilot gi",
          category: "gis",
          variantKind: "size",
          summary: "Fictional presentation fixture",
          description: "Supplier imagery has not been supplied.",
          color: "#222222",
          variants: [
            { id: "A1", label: "A1", sku: "PILOT-A1", priceUsd: 99, stock: 5 },
          ],
          images: [],
          status: "published",
          source: "supplier",
          revision: 1,
          createdAt: "2026-12-22T10:00:00Z",
          updatedAt: "2026-12-22T10:00:00Z",
        },
      ]),
    );
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".home-page .product-grid").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const photos = [
      ...document.querySelectorAll(
        ".home-page .product-grid .product-photo img",
      ),
    ];
    return (
      photos.length === 4 &&
      photos.every((image) => image.complete && image.naturalWidth > 0)
    );
  });
  assert.equal(
    await page
      .getByRole("link", { name: "Photo pending pilot gi", exact: true })
      .count(),
    0,
  );
  await fits(page, "mobile home");
  await page.goto(base + "/catalog", { waitUntil: "networkidle" });
  const filters = page.getByRole("button", { name: /^Filters/ });
  const grid = page.getByTestId("catalog-products");
  const first = grid.locator(".product-card").first();
  await first.waitFor();
  assert.equal(await filters.getAttribute("aria-expanded"), "false");
  assert.equal(await page.locator("#catalog-refinements").isVisible(), false);
  const collapsed = (await first.boundingBox()).y;
  assert(
    collapsed < 950,
    "A first product should start within the mobile viewport",
  );
  await filters.click();
  assert.equal(await filters.getAttribute("aria-expanded"), "true");
  const expanded = (await first.boundingBox()).y;
  assert(
    expanded - collapsed >= 180,
    "Collapsed refinements materially shorten the mobile catalog",
  );
  const category = page
    .locator("#catalog-refinements")
    .getByRole("link", { name: "BJJ gis", exact: true });
  const target = await category.boundingBox();
  assert(target.height >= 44, "Filter chips have a usable mobile touch target");
  await category.click();
  await page.waitForURL((url) => url.searchParams.get("category") === "gis");
  await page
    .getByRole("heading", { name: "Photo pending pilot gi", exact: true })
    .waitFor();
  await page.getByLabel("Search gear", { exact: true }).fill("Matwork");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("q") === "Matwork");
  await page
    .getByRole("heading", { name: "Matwork Training Gi", exact: true })
    .waitFor();
  await page.getByLabel("Sort by", { exact: true }).selectOption("price-desc");
  await page.waitForURL((url) => url.searchParams.get("sort") === "price-desc");
  await page.getByLabel("In stock only", { exact: true }).check();
  await page.waitForURL((url) => url.searchParams.get("stock") === "1");
  await page.getByRole("link", { name: "Clear filters", exact: true }).click();
  await page.waitForURL(base + "/catalog");
  await expect(page.getByLabel("Search gear", { exact: true })).toHaveValue("");
  // Cached client navigation changes the URL before React finishes rendering.
  // Wait for the actual fields and results, never just the history URL.
  for (let cycle = 0; cycle < 3; cycle++) {
    await page.goBack({ waitUntil: "networkidle" });
    await expect(grid.locator(".product-card")).toHaveCount(1);
    await expect(page.getByLabel("Search gear", { exact: true })).toHaveValue(
      "Matwork",
    );
    await expect(page.getByLabel("Sort by", { exact: true })).toHaveValue(
      "price-desc",
    );
    await expect(page.getByLabel("In stock only", { exact: true })).toBeChecked();
    await page.goForward({ waitUntil: "networkidle" });
    await expect(grid.locator(".product-card")).toHaveCount(22);
    await expect(page.getByLabel("Search gear", { exact: true })).toHaveValue("");
    await expect(page.getByLabel("Sort by", { exact: true })).toHaveValue(
      "featured",
    );
    await expect(page.getByLabel("In stock only", { exact: true })).not.toBeChecked();
  }
  await filters.click();
  await page.keyboard.press("Escape");
  assert.equal(await filters.getAttribute("aria-expanded"), "false");
  assert(
    await filters.evaluate((element) => element === document.activeElement),
  );
  await fits(page, "mobile catalog");
  await page.setViewportSize({ width: 1440, height: 950 });
  assert(
    await page.locator("#catalog-refinements").isVisible(),
    "Desktop refinements stay visible",
  );
  await fits(page, "desktop catalog");
  await page.setViewportSize({ width: 375, height: 950 });
  await page.goto(base + "/products/nak-muay-forge-classic-gloves", {
    waitUntil: "networkidle",
  });
  await expect(page.getByTestId("selected-variant-price")).toHaveText("$78.00 USD");
  await page.getByRole("button", { name: /^12 oz/ }).click();
  await expect(page.getByTestId("selected-variant-price")).toHaveText("$82.00 USD");
  await expect(page.getByRole("button", { name: /^Add to cart/ })).toHaveText("Add to cart · $82.00");
  await page.goto(base + "/products/nak-muay-forge-matwork-gi", {
    waitUntil: "networkidle",
  });
  const available = await page.getByLabel("Quantity", { exact: true }).getAttribute("max");
  assert(Number(available) > 1);
  await page.getByLabel("Quantity", { exact: true }).fill(available);
  await page.getByRole("button", { name: /^Add to cart/ }).click();
  await expect(page.getByRole("button", { name: "All stock is in your cart", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "View cart", exact: true }).click();
  await page.waitForURL("**/cart");
  const cartQuantity = page.getByRole("spinbutton", { name: "Quantity for Matwork Training Gi (A1)", exact: true });
  await expect(cartQuantity).toHaveValue(available);
  await cartQuantity.fill("1");
  await page.getByText(/Demo total \$116\.00/).waitFor();
  const cartPhoto = page.getByRole("link", { name: "View Matwork Training Gi", exact: true });
  await expect(cartPhoto.getByRole("img")).toBeVisible();
  assert((await cartPhoto.boundingBox()).width >= 44);
  assert((await cartQuantity.boundingBox()).height >= 44);
  await cartPhoto.click();
  await page.waitForURL("**/products/nak-muay-forge-matwork-gi");
  await page.getByRole("heading", { name: "Matwork Training Gi", exact: true }).waitFor();
  await page.getByRole("button", { name: "View cart", exact: true }).click();
  await page.waitForURL("**/cart");
  await expect(cartQuantity).toHaveValue("1");
  await page.getByRole("link", { name: "Continue shopping", exact: true }).click();
  await page.waitForURL("**/catalog");
  await page.getByRole("link", { name: "Cart 1", exact: true }).click();
  await page.waitForURL("**/cart");
  await page.getByRole("button", { name: "Place simulated order", exact: true }).waitFor();
  await page.screenshot({ path: path.join(artifactsDir, "pilot-cart-375.png"), fullPage: true });
  for (const width of [320, 768, 900, 1024, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    await fits(page, `cart and navigation at ${width}px`);
  }
  await page.screenshot({ path: path.join(artifactsDir, "pilot-cart-1440.png"), fullPage: true });
  await page.setViewportSize({ width: 375, height: 950 });
  const buyerField = await page
    .getByLabel("Buyer name", { exact: true })
    .boundingBox();
  const buyerLabel = await page
    .locator(".buyer-fields label")
    .first()
    .boundingBox();
  assert(
    buyerField.height >= 44 && buyerField.width >= buyerLabel.width - 1,
    "Buyer fields fill their column and offer a usable touch target",
  );
  const commission = page.locator(".commission-disclosure");
  assert.equal(await commission.getAttribute("open"), null);
  assert.equal(
    await page.getByRole("button", { name: "2%", exact: true }).isVisible(),
    false,
  );
  await commission.getByText("Commission demo", { exact: true }).click();
  await page.getByRole("button", { name: "2%", exact: true }).click();
  await page
    .getByLabel("Buyer name", { exact: true })
    .fill("Supplier meeting demo");
  await page
    .getByRole("button", { name: "Place simulated order", exact: true })
    .click();
  await page.waitForURL("**/order/**");
  await page.getByRole("heading", { name: /Order DEMO-/ }).waitFor();
  await page.getByText("$1.96", { exact: true }).waitFor();
  await fits(page, "mobile simulated confirmation");
  const second = await contextAt(375),
    supplier = second.page;
  await supplier.goto(base + "/portal", { waitUntil: "networkidle" });
  await supplier
    .getByRole("button", { name: /Nak Muay Forge supplier/i })
    .click();
  await supplier.waitForURL("**/supplier");
  await supplier
    .getByRole("link", { name: "Create your first product", exact: true })
    .waitFor();
  await supplier.locator("#operations-title").waitFor();
  assert(
    (await supplier.locator("#supplier-listings").boundingBox()).y <
      (await supplier.locator("#operations-title").boundingBox()).y,
  );
  await fits(supplier, "mobile first supplier");
  await supplier
    .getByRole("link", { name: "Switch account", exact: true })
    .click();
  await supplier.getByRole("button", { name: /Marketplace Admin/i }).click();
  await supplier.waitForURL("**/admin");
  await supplier.locator("#operations-title").waitFor();
  assert(
    (await supplier.locator("#supplier-applications").boundingBox()).y <
      (await supplier.locator("#operations-title").boundingBox()).y,
  );
  assert(
    (await supplier.locator("#publication-review").boundingBox()).y <
      (await supplier.locator("#operations-title").boundingBox()).y,
  );
  await fits(supplier, "mobile review priorities");
  await supplier.setViewportSize({ width: 1440, height: 950 });
  await fits(supplier, "desktop review priorities");
  assert.deepEqual(errors, [], "No client runtime errors in the pilot journey");
  console.log(
    "PILOT DEMO PASSED — pictured home selection, keyboard skip/focus, compact 44px mobile filters, canonical search/back/forward, clear cart total and optional commission, first-product guidance, review-first workspaces and 375/1440px",
  );
} catch (error) {
  console.error("PILOT DEMO FAILED", error.stack);
  if (activePage)
    console.error(
      "Pilot page:",
      await activePage
        .locator("main")
        .innerText()
        .catch(() => "Unavailable"),
    );
  process.exitCode = 1;
} finally {
  await browser.close();
}
