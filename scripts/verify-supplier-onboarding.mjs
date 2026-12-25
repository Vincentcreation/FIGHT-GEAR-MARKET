import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.BASE_URL || "http://localhost:3000";
const brandName = "Grappling Demo " + Date.now().toString(36);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 375, height: 900 } });
page.setDefaultTimeout(12000);
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

async function applicant() {
  await page.goto(base + "/sell", { waitUntil: "networkidle" });
  const signout = page.getByRole("button", { name: "Sign out", exact: true });
  if (await signout.count()) await signout.click();
  await page
    .getByRole("button", { name: "Start application demo", exact: true })
    .click();
}
async function admin() {
  await page.goto(base + "/portal", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Marketplace Admin/ }).click();
  await page.waitForURL("**/admin");
}

try {
  await applicant();
  await page.getByLabel("Brand name", { exact: true }).fill(brandName);
  await page
    .getByLabel("Tagline", { exact: true })
    .fill("Fight gear for striking and grappling");
  await page.getByLabel("Based in", { exact: true }).fill("Bangkok, Thailand");
  await page
    .getByLabel("Brand description", { exact: true })
    .fill("Equipment and apparel for boxing, BJJ and MMA.");
  await page
    .getByLabel("Website (optional)", { exact: true })
    .fill("https://example.test/");
  await page
    .getByLabel("Contact name", { exact: true })
    .fill("Demo Supplier Contact");
  await page
    .getByLabel("Business email", { exact: true })
    .fill("private-demo@example.test");
  await page.getByLabel("I am authorized to represent this brand.").check();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Mobile application must fit the viewport",
  );
  await page
    .getByRole("button", { name: "Submit application", exact: true })
    .click();
  await page.getByTestId("application-pending").waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("application-pending").waitFor();
  await page.goto(base + "/brands", { waitUntil: "networkidle" });
  assert.equal(
    await page.getByRole("link", { name: new RegExp(brandName) }).count(),
    0,
    "Pending brand must stay off the public directory",
  );
  await page.goto(base + "/supplier", { waitUntil: "networkidle" });
  await page
    .getByRole("heading", { name: "Marketplace access pending", exact: true })
    .waitFor();

  await admin();
  let review = page
    .getByTestId("application-review")
    .filter({ hasText: brandName });
  await review
    .getByLabel("Review note", { exact: true })
    .fill("Please add your product range.");
  await review
    .getByRole("button", { name: "Request changes", exact: true })
    .click();
  await review.waitFor({ state: "detached" });
  await applicant();
  await page
    .getByTestId("application-feedback")
    .filter({ hasText: "Please add your product range." })
    .waitFor();
  await page
    .getByLabel("Brand description", { exact: true })
    .fill("Boxing gloves, training shorts and grappling apparel.");
  await page
    .getByRole("button", { name: "Resubmit application", exact: true })
    .click();
  await page.getByTestId("application-pending").waitFor();
  await admin();
  review = page
    .getByTestId("application-review")
    .filter({ hasText: brandName });
  await review
    .getByRole("button", { name: "Approve supplier", exact: true })
    .click();
  await review.waitFor({ state: "detached" });

  await page.goto(base + "/portal", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Demo Supplier Contact/ }).click();
  await page.waitForURL("**/supplier");
  await page.getByRole("heading", { name: brandName, exact: true }).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("heading", { name: brandName, exact: true }).waitFor();
  await page
    .getByRole("link", { name: "View brand profile", exact: true })
    .click();
  const brandUrl = page.url();
  await page.getByRole("heading", { name: brandName, exact: true }).waitFor();
  assert(
    !(await page.locator("body").innerText()).includes(
      "private-demo@example.test",
    ),
    "Public brand must hide contact information",
  );
  assert.equal(
    await page
      .getByRole("link", { name: "Visit brand website", exact: true })
      .getAttribute("href"),
    "https://example.test/",
  );
  await page.goto(base + "/supplier/products/new", {
    waitUntil: "networkidle",
  });
  await page
    .getByLabel("Product name", { exact: true })
    .fill("New brand demo gi");
  await page.getByLabel("Category", { exact: true }).selectOption("gis");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page
    .getByTestId("listing-status")
    .filter({ hasText: "Draft" })
    .waitFor();
  assert.equal(
    await page
      .getByTestId("variant-row")
      .first()
      .getByLabel("Label", { exact: true })
      .inputValue(),
    "A0",
    "A new gi draft must use gi size defaults",
  );
  await page
    .getByRole("button", { name: "Submit for review", exact: true })
    .click();
  await page
    .getByTestId("listing-status")
    .filter({ hasText: "Pending review" })
    .waitFor();
  await admin();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await page
    .locator(".listing-table li")
    .filter({ hasText: "New brand demo gi" })
    .filter({ hasText: "Published" })
    .waitFor();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.goto(brandUrl, { waitUntil: "networkidle" });
  await page
    .getByRole("link", { name: "New brand demo gi", exact: true })
    .click();
  await page.getByRole("button", { name: /Add to cart/ }).click();
  await page.goto(base + "/cart", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: brandName, exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Place simulated order", exact: true })
    .click();
  await page.waitForURL("**/order/**");
  assert((await page.locator("body").innerText()).includes(brandName));
  assert.deepEqual(pageErrors, [], "Onboarding must not cause browser errors");
  console.log(
    "SUPPLIER ONBOARDING PASSED — mobile application, rejection, revision, approved brand and account, new-brand checkout",
  );
} catch (error) {
  console.error("SUPPLIER ONBOARDING FAILED", error.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}
