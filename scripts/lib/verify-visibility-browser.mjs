import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import Papa from "papaparse";

export async function verifyVisibilityBrowser({
  page,
  base,
  connected,
  choose,
  fits,
  editPath,
  productPath,
  fixture,
  pageAt,
}) {
  const name = "Pilot Fit Gi Updated";
  const open = (path) => page.goto(base + path, { waitUntil: "networkidle" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await open(productPath);
  await page.getByRole("button", { name: /^Add to cart/ }).click();
  await page
    .getByRole("status")
    .filter({ hasText: /Added 1/ })
    .waitFor();
  await open(editPath);
  if (connected) fixture.dropVisibilityAck = true;
  await button("Pause product").click();
  if (connected) {
    await page
      .getByRole("status")
      .filter({ hasText: /Visibility could not be confirmed/ })
      .waitFor();
    assert.equal(
      fixture.visibilityWrites,
      1,
      "An uncertain visibility response must not trigger another write",
    );
    await button("Refresh visibility").click();
  }
  await page.locator('[data-shop-visibility="paused"]').waitFor();
  assert.equal(
    await page
      .getByRole("link", { name: "View in catalog", exact: true })
      .count(),
    0,
  );
  await fits(page, 375);
  await fits(page, 1440);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator('[data-shop-visibility="paused"]').waitFor();
  await open("/cart");
  await page
    .getByRole("region", { name: "Unavailable cart items", exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Place simulated order", exact: true })
      .count(),
    0,
  );
  await fits(page, 375);
  await fits(page, 1440);
  await open("/catalog");
  assert.equal(await page.getByRole("link", { name, exact: true }).count(), 0);
  await open(productPath);
  await page
    .getByRole("heading", { name: "Product not found", exact: true })
    .waitFor();
  if (connected) {
    const anonymous = await pageAt(productPath);
    await anonymous
      .getByRole("heading", { name: "Product not found", exact: true })
      .waitFor();
    await anonymous.context().close();
  }
  await choose(page, "other");
  await page
    .getByRole("link", { name: "Create your first product", exact: true })
    .waitFor();
  assert.equal(
    await page.getByRole("link", { name: "Open", exact: true }).count(),
    0,
  );
  await open(editPath);
  await page
    .getByRole("heading", { name: "Listing not found", exact: true })
    .waitFor();
  await choose(page, "supplier");
  await page.getByText("Filter products", { exact: true }).click();
  await page
    .getByLabel("Shop visibility", { exact: true })
    .selectOption("paused");
  await page.getByText(name, { exact: true }).waitFor();
  const download = page.waitForEvent("download");
  await button("Export matching inventory CSV").click();
  const csv = await readFile(await (await download).path(), "utf8");
  const rows = Papa.parse(csv, { header: true }).data;
  assert.equal(rows.length, 3);
  assert(
    rows.every(
      (row) => row.shop_visibility === "paused" && row.status === "published",
    ),
  );
  await open(editPath);
  await page
    .getByTestId("variant-row")
    .first()
    .getByLabel("Stock", { exact: true })
    .fill("2");
  await button("Save stock").click();
  await page
    .getByTestId("listing-feedback")
    .filter({ hasText: "Stock saved." })
    .waitFor();
  // Content review stays independent and must preserve a pause after approval.
  await page
    .getByRole("link", { name: "Propose a content update", exact: true })
    .click();
  await button("Create content draft").click();
  assert.equal(
    await page.getByRole("link", { name: "View in shop", exact: true }).count(),
    0,
  );
  await page
    .getByLabel("Summary", { exact: true })
    .fill("Reviewed while paused; ready for the next round.");
  const revision = Number(
    await page
      .locator("[data-change-revision]")
      .getAttribute("data-change-revision"),
  );
  await button("Save content draft").click();
  await page.waitForFunction(
    (expected) =>
      document
        .querySelector("[data-change-revision]")
        ?.getAttribute("data-change-revision") === String(expected),
    revision + 1,
  );
  await button("Submit content update").click();
  await page.locator('[data-change-status="pending_review"]').waitFor();
  await choose(page, "admin");
  const review = page.getByRole("article", {
    name: `Review content update for ${name}`,
    exact: true,
  });
  await review
    .getByText(/Paused in shop. Approving this correction keeps/)
    .waitFor();
  await review
    .getByRole("button", { name: "Approve content update", exact: true })
    .click();
  await review.waitFor({ state: "detached" });
  await choose(page, "supplier");
  await open(editPath);
  await page.locator('[data-shop-visibility="paused"]').waitFor();
  assert.equal(
    await page
      .getByTestId("variant-row")
      .first()
      .getByLabel("Stock", { exact: true })
      .inputValue(),
    "2",
  );
  await button("Resume product").click();
  await page.locator('[data-shop-visibility="live"]').waitFor();
  await open(productPath);
  await page.getByRole("heading", { name, exact: true }).waitFor();
  await open("/cart");
  assert.equal(
    await page
      .getByRole("region", { name: "Unavailable cart items", exact: true })
      .count(),
    0,
  );
  await button("Place simulated order").waitFor();
  await open("/supplier");
  await page.getByText("Filter products", { exact: true }).click();
  await page
    .getByLabel("Shop visibility", { exact: true })
    .selectOption("live");
  await page.getByText(name, { exact: true }).waitFor();
  await page
    .getByLabel("Shop visibility", { exact: true })
    .selectOption("paused");
  assert.equal(
    await page.getByRole("link", { name: "Open", exact: true }).count(),
    0,
  );
  await fits(page, 375);
  await fits(page, 1440);
  console.log(
    `LISTING VISIBILITY PASSED (${connected ? "connected HTTP double" : "demo"}) — pause/resume, reload, hidden storefront, unavailable saved cart, scoped visibility filters/CSV, private stock, content approval while paused, resume with current content and 375/1440px`,
  );
}
