import assert from "node:assert/strict";
import { chromium } from "playwright";

// Run against a default/demo instance. Hosted services are not used.
const base = process.env.BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 950 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

async function open(route) {
  await page.goto(`${base}${route}`, { waitUntil: "networkidle" });
}

async function fitsViewport(label) {
  const metrics = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.ok(
    metrics.content <= metrics.width,
    `${label}: horizontal overflow (${metrics.content} > ${metrics.width})`,
  );
}

try {
  await open("/");
  await page
    .getByRole("heading", { name: "Fight gear. Every discipline." })
    .waitFor();
  assert.equal(await page.locator(".brand-logo__img").count(), 1);
  await page.waitForFunction(() => {
    const hero = document.querySelector(".hero__image");
    return hero?.complete && hero.naturalWidth > 0;
  });
  assert.equal(await page.locator(".discipline-card").count(), 3);
  await fitsViewport("desktop home");

  await page
    .getByRole("link", { name: /Grappling.*Explore grappling/ })
    .click();
  await page.waitForURL("**/catalog?discipline=grappling");
  await page
    .getByRole("heading", { name: "Matwork Training Gi", exact: true })
    .waitFor();
  assert.equal(await page.locator(".product-card").count(), 4);
  assert.deepEqual(
    [
      ...new Set(
        await page.locator(".product-card__category").allTextContents(),
      ),
    ].sort(),
    ["BJJ gis", "Rashguards"],
  );

  await page.getByLabel("Search gear", { exact: true }).fill("Matwork");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("q") === "Matwork");
  assert.equal(new URL(page.url()).searchParams.get("discipline"), "grappling");
  await page
    .getByRole("heading", { name: "Matwork Training Gi", exact: true })
    .waitFor();
  assert.equal(await page.locator(".product-card").count(), 1);

  // A SKU query can be shared directly and combined with brand/category filters.
  await open("/catalog?q=NMF-GI-A2&brand=nak-muay-forge&category=gis");
  await page
    .getByRole("heading", { name: "Matwork Training Gi", exact: true })
    .waitFor();
  assert.equal(await page.locator(".product-card").count(), 1);
  assert.equal(
    await page.getByLabel("Search gear", { exact: true }).inputValue(),
    "NMF-GI-A2",
  );

  await open("/catalog?discipline=grappling");
  await page.getByLabel("Sort by", { exact: true }).selectOption("price-asc");
  await page.waitForURL((url) => url.searchParams.get("sort") === "price-asc");
  await page
    .getByRole("heading", { name: "No-Gi Training Rashguard", exact: true })
    .waitFor();
  assert.deepEqual(await page.locator(".product-card h3").allTextContents(), [
    "No-Gi Training Rashguard",
    "Session Rashguard",
    "Open Mat Gi",
    "Matwork Training Gi",
  ]);
  await page.getByLabel("In stock only", { exact: true }).check();
  await page.waitForURL((url) => url.searchParams.get("stock") === "1");
  assert.equal(new URL(page.url()).searchParams.get("discipline"), "grappling");
  assert.equal(new URL(page.url()).searchParams.get("sort"), "price-asc");
  // The gi with an unavailable A2 remains browsable because its other sizes are available.
  await page
    .getByRole("heading", { name: "Open Mat Gi", exact: true })
    .waitFor();
  assert.equal(await page.locator(".product-card").count(), 4);

  await page
    .getByLabel("Search gear", { exact: true })
    .fill("no-such-product-fgm");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("heading", { name: "No products match", exact: true })
    .waitFor();
  await page.getByRole("link", { name: "Clear filters", exact: true }).click();
  await page.waitForURL(`${base}/catalog`);
  await page
    .getByRole("heading", { name: "Matwork Training Gi", exact: true })
    .waitFor();
  assert.equal(await page.locator(".product-card").count(), 21);

  // Arbitrary query values must show an empty state rather than crash the page.
  for (const discipline of ["constructor", "__proto__", "unknown"]) {
    await open(`/catalog?discipline=${discipline}`);
    await page
      .getByRole("heading", { name: "No products match", exact: true })
      .waitFor();
  }

  await open("/products/siam-strike-open-mat-gi");
  await page.getByRole("button", { name: /A2.*Out of stock/ }).click();
  assert.ok(
    await page
      .getByRole("button", { name: "Out of stock", exact: true })
      .isDisabled(),
  );

  await open("/products/nak-muay-forge-matwork-gi");
  await page.getByRole("button", { name: /^A2/ }).click();
  await page.getByRole("button", { name: /Add to cart/ }).click();
  await page
    .getByText("Added 1 × Matwork Training Gi (A2) to cart.", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "View cart", exact: true }).click();
  await page.waitForURL("**/cart");
  await page
    .getByRole("heading", { name: "Nak Muay Forge", exact: true })
    .waitFor();
  await page.getByRole("button", { name: /Place simulated order/ }).click();
  await page.waitForURL("**/order/**");
  await page.getByRole("heading", { name: /Order DEMO-/ }).waitFor();
  assert.ok(
    await page
      .locator(".order-confirm")
      .getByText(/Matwork Training Gi/)
      .isVisible(),
  );

  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    for (const route of [
      "/",
      "/catalog",
      "/products/nak-muay-forge-matwork-gi",
      "/cart",
      "/about",
      "/help",
      "/sell",
      "/portal",
    ]) {
      await open(route);
      await fitsViewport(`${width}px ${route}`);
    }
    if (width === 375) {
      const menu = page.getByRole("button", { name: "Menu", exact: true });
      await menu.click();
      assert.equal(await menu.getAttribute("aria-expanded"), "true");
      await page.keyboard.press("Escape");
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
      assert.ok(
        await menu.evaluate((element) => element === document.activeElement),
      );
      await menu.click();
      await page
        .getByRole("navigation", { name: "Primary" })
        .getByRole("link", { name: "How it works", exact: true })
        .click();
      await page.waitForURL("**/help");
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
    }
  }

  await open("/portal");
  await page.getByRole("button", { name: /Marketplace Admin/ }).click();
  await page.waitForURL("**/admin");
  await page.getByText("Launch preparation", { exact: true }).click();
  await page
    .getByRole("region", { name: "Launch preparation checklist", exact: true })
    .getByRole("table")
    .waitFor();
  assert.ok(
    await page
      .getByRole("rowheader", { name: "Real supplier catalog", exact: true })
      .isVisible(),
  );
  await page.setViewportSize({ width: 375, height: 950 });
  await fitsViewport("mobile admin launch guide");
  assert.deepEqual(errors, [], "Client runtime errors");
  console.log(
    "STOREFRONT PASSED — search, filters, sort, gi order, empty states, launch guide and 375px/1440px layouts",
  );
} finally {
  await context.close();
  await browser.close();
}
