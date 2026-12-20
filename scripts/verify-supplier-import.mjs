import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.BASE_URL || "http://localhost:3000";
const template = await readFile(
  new URL("../public/templates/fgm-catalog-template.csv", import.meta.url),
  "utf8",
);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 375, height: 950 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const open = (route) => page.goto(base + route, { waitUntil: "networkidle" });
const saved = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("fgm-portal-listings") || "[]"),
  );
async function fits(label) {
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
    `${label} must fit the viewport`,
  );
}
async function preview(text) {
  await page.getByLabel("CSV content", { exact: true }).fill(text);
  await page
    .getByRole("button", { name: "Preview import", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Review your import", exact: true })
    .waitFor();
}
async function signIn(name) {
  await open("/portal");
  const signOut = page.getByRole("button", { name: "Sign out", exact: true });
  if (await signOut.count()) await signOut.click();
  await page.getByRole("button", { name }).click();
}

try {
  await open("/supplier/import");
  await page
    .getByRole("heading", { name: "Sign in required", exact: true })
    .waitFor();
  assert.equal(
    await page.getByLabel("CSV content", { exact: true }).count(),
    0,
  );
  await signIn(/Nak Muay Forge supplier/);
  await page
    .getByRole("link", { name: "Import catalog CSV", exact: true })
    .click();
  await page.waitForURL("**/supplier/import");
  assert.equal(
    await page
      .getByRole("link", { name: "Download CSV template", exact: true })
      .getAttribute("href"),
    "/templates/fgm-catalog-template.csv",
  );
  await page.getByLabel("Choose a CSV file", { exact: true }).setInputFiles({
    name: "catalog.xlsx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("not a CSV"),
  });
  await page
    .getByRole("alert")
    .filter({ hasText: "Export Excel workbooks as CSV" })
    .waitFor();
  await preview(template.replace("80.00", "-1"));
  await page
    .getByRole("heading", {
      name: "Fix the file before importing",
      exact: true,
    })
    .waitFor();
  assert.equal(
    await page.getByRole("button", { name: /Create .* drafts/ }).count(),
    0,
  );
  assert.equal((await saved()).length, 0);

  await page.getByLabel("Choose a CSV file", { exact: true }).setInputFiles({
    name: "catalog.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(template),
  });
  await page
    .getByRole("button", { name: "Preview import", exact: true })
    .click();
  await page
    .getByText("2 products · 3 variants · Prices in USD", { exact: true })
    .waitFor();
  await page
    .getByText("Sample Training Gloves · 2 variants", { exact: true })
    .click();
  await page
    .getByRole("region", {
      name: "Variants for Sample Training Gloves",
      exact: true,
    })
    .getByRole("rowheader", { name: "12 oz", exact: true })
    .waitFor();
  await fits("Mobile expanded import preview");
  assert.equal((await saved()).length, 0, "Preview must never create drafts");
  const otherTab = await context.newPage();
  await otherTab.goto(base + "/supplier/products/new", {
    waitUntil: "networkidle",
  });
  await otherTab
    .getByLabel("Product name", { exact: true })
    .fill("Other-tab draft");
  await otherTab
    .getByRole("button", { name: "Save draft", exact: true })
    .click();
  await otherTab
    .getByTestId("listing-status")
    .filter({ hasText: "Draft" })
    .waitFor();
  await otherTab.waitForFunction(() =>
    localStorage.getItem("fgm-portal-listings")?.includes("Other-tab draft"),
  );
  await otherTab.close();
  await page
    .getByRole("button", { name: "Create 2 drafts", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "2 drafts created", exact: true })
    .waitFor();
  const imported = await saved();
  assert.equal(imported.length, 3);
  assert.ok(
    imported.some((listing) => listing.name === "Other-tab draft"),
    "An import must preserve a draft saved from another tab",
  );
  assert.ok(
    imported.every(
      (listing) =>
        listing.status === "draft" &&
        listing.brandId === "brand-nak-muay-forge",
    ),
  );
  assert.equal(
    imported.find((listing) => listing.name === "Sample Training Gloves")
      .variants[1].priceUsd,
    84,
  );
  await page
    .getByRole("link", { name: "Open Sample Training Gloves", exact: true })
    .click();
  await page
    .getByTestId("listing-status")
    .filter({ hasText: "Draft" })
    .waitFor();
  const firstListingUrl = page.url();
  assert.equal(await page.getByTestId("variant-row").count(), 2);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(
    await page
      .getByTestId("variant-row")
      .first()
      .getByLabel("SKU", { exact: true })
      .inputValue(),
    "FGM-SAMPLE-G-12",
  );
  await open("/catalog");
  assert.equal(
    await page
      .getByRole("link", { name: "Sample Training Gloves", exact: true })
      .count(),
    0,
    "Imports remain private before review",
  );

  await open("/supplier/import");
  await preview(template);
  await page
    .getByRole("alert")
    .filter({ hasText: "already imported" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Create 2 drafts", exact: true })
      .count(),
    0,
  );
  assert.equal(
    (await saved()).length,
    3,
    "Repeating an import must not duplicate or overwrite listings",
  );
  await preview(
    template
      .replaceAll("sample-gloves,", "another-key,")
      .replaceAll("sample-gi,", "another-gi,"),
  );
  await page
    .getByRole("alert")
    .filter({ hasText: /SKU .*already exists/ })
    .waitFor();
  assert.equal((await saved()).length, 3);

  await page.setViewportSize({ width: 1440, height: 950 });
  await preview(
    template
      .replaceAll("sample-gloves,", "fresh-key,")
      .replaceAll("sample-gi,", "fresh-gi,")
      .replaceAll("FGM-SAMPLE-", "FRESH-"),
  );
  await page
    .getByText("2 products · 3 variants · Prices in USD", { exact: true })
    .waitFor();
  await fits("Desktop import preview");
  await signIn(/Siam Strike Co. supplier/);
  await page.goto(firstListingUrl, { waitUntil: "networkidle" });
  await page
    .getByRole("heading", { name: "Listing not found", exact: true })
    .waitFor();
  await signIn(/Marketplace Admin/);
  await open("/supplier/import");
  await page
    .getByRole("heading", { name: "Access denied", exact: true })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "SUPPLIER IMPORT PASSED — CSV file and paste, preview, errors, private drafts, reload, duplicate prevention, brand isolation and responsive layout",
  );
} finally {
  await browser.close();
}
