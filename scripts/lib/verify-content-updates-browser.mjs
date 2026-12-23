import assert from "node:assert/strict";
import { expect } from "playwright/test";

export async function verifyContentUpdatesBrowser({
  page,
  base,
  connected,
  choose,
  fits,
  editPath,
  productPath,
  fixture,
}) {
  const changesPath = editPath + "/changes";
  const newName = "Pilot Fit Gi Updated";
  const open = (path) => page.goto(base + path, { waitUntil: "networkidle" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const editor = () =>
    page.getByRole("region", { name: "Content update draft", exact: true });
  const save = async () => {
    const revision = Number(
      await editor().getAttribute("data-change-revision"),
    );
    await button("Save content draft").click();
    await page.waitForFunction((expected) => {
      const form = document.querySelector(
        '[data-change-status="draft"], [data-change-status="rejected"]',
      );
      return (
        form?.getAttribute("data-change-revision") === String(expected) &&
        form.querySelector('button[type="submit"]')?.disabled
      );
    }, revision + 1);
  };
  const submit = async () => {
    await button("Submit content update").click();
    await page.locator('[data-change-status="pending_review"]').waitFor();
  };
  await open(editPath);
  await page
    .getByRole("link", { name: "Propose a content update", exact: true })
    .click();
  if (connected) fixture.dropCreateAck = true;
  await button("Create content draft").click();
  if (connected) {
    await page
      .getByRole("alert")
      .filter({ hasText: /could not be confirmed/ })
      .first()
      .waitFor();
    assert.equal(
      fixture.changes.length,
      1,
      "An uncertain create response must not trigger another create",
    );
    await button("Refresh updates").click();
  }
  await editor().waitFor();
  assert(
    await button("Submit content update").isDisabled(),
    "Unchanged content must not be submitted",
  );
  await page.getByLabel("Product name", { exact: true }).fill(newName);
  await page
    .getByLabel("Summary", { exact: true })
    .fill("Supplier correction for this exact gi.");
  await page
    .getByLabel("Care instructions", { exact: true })
    .fill("Confirmed supplier care: cold wash and air dry.");
  await page.getByLabel("A2 measurement 2", { exact: true }).fill("76–90");
  assert(
    await button("Submit content update").isDisabled(),
    "Save the edited draft before submission",
  );
  await save();
  await fits(page, 375);
  await fits(page, 1440);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(
    await page.getByLabel("Product name", { exact: true }).inputValue(),
    newName,
  );
  await open(productPath);
  await page
    .getByRole("heading", { name: "Pilot Fit Gi", exact: true })
    .waitFor();
  await open(changesPath);
  await submit();
  assert(
    await page.getByLabel("Care instructions", { exact: true }).isDisabled(),
  );
  // Stock remains an independent supplier operation during content review.
  await open(editPath);
  await page
    .getByTestId("variant-row")
    .first()
    .getByLabel("Stock", { exact: true })
    .fill("3");
  await button("Save stock").click();
  await page
    .getByTestId("listing-feedback")
    .filter({ hasText: "Stock saved." })
    .waitFor();
  await choose(page, "other");
  await open(changesPath);
  await page
    .getByRole("heading", {
      name: "Published product unavailable",
      exact: true,
    })
    .waitFor();
  assert.equal(
    await page.getByLabel("Product name", { exact: true }).count(),
    0,
  );
  assert.equal(
    await page.getByText(newName, { exact: true }).count(),
    0,
    "A foreign supplier must not receive the private proposal",
  );
  await choose(page, "admin");
  await expect(page.getByTestId("ops-content-updates")).toHaveText("1");
  await page.locator(".ops-actions li")
    .filter({ hasText: "Published content awaiting review" })
    .getByRole("link", { name: "Open task", exact: true }).click();
  await page.waitForURL("**/admin#content-review");
  let review = page.getByRole("article", {
    name: "Review content update for Pilot Fit Gi",
    exact: true,
  });
  await review
    .getByText("Compare published and proposed content", { exact: true })
    .click();
  await review
    .getByRole("region", { name: "Published content", exact: true })
    .getByRole("heading", { name: "Pilot Fit Gi", exact: true })
    .waitFor();
  await review
    .getByRole("region", { name: "Proposed content", exact: true })
    .getByRole("heading", { name: newName, exact: true })
    .waitFor();
  await fits(page, 375);
  await fits(page, 1440);
  assert(
    await review
      .getByRole("button", { name: "Request content changes", exact: true })
      .isDisabled(),
  );
  await review
    .getByLabel("Content review note", { exact: true })
    .fill("Confirm the A2 garment measurements.");
  await review
    .getByRole("button", { name: "Request content changes", exact: true })
    .click();
  await review.waitFor({ state: "detached" });
  await expect(page.getByTestId("ops-content-updates")).toHaveText("0");
  await choose(page, "supplier");
  await expect(page.getByTestId("ops-content-updates")).toHaveText("1");
  await open(changesPath);
  await page.locator('[data-change-status="rejected"]').waitFor();
  await page
    .getByText(/Review note:.*Confirm the A2 garment measurements/)
    .waitFor();
  await page.getByLabel("A2 measurement 1", { exact: true }).fill("176–185");
  await save();
  await submit();
  await choose(page, "admin");
  review = page.getByRole("article", {
    name: "Review content update for Pilot Fit Gi",
    exact: true,
  });
  if (connected) fixture.dropApproveAck = true;
  await review
    .getByRole("button", { name: "Approve content update", exact: true })
    .click();
  if (connected) {
    await page
      .getByRole("alert")
      .filter({ hasText: /could not be confirmed/ })
      .first()
      .waitFor();
    await button("Refresh content queue").click();
  }
  await review.waitFor({ state: "detached" });
  await expect(page.getByTestId("ops-content-updates")).toHaveText("0");
  await open(productPath);
  await page.getByRole("heading", { name: newName, exact: true }).waitFor();
  const chart = page.getByRole("region", {
    name: `Size guide for ${newName}`,
    exact: true,
  });
  await chart.getByText("176–185", { exact: true }).waitFor();
  await chart.getByText("76–90", { exact: true }).waitFor();
  await page
    .getByRole("region", { name: "Product care", exact: true })
    .getByText(/Confirmed supplier care/)
    .waitFor();
  await choose(page, "supplier");
  await open(editPath);
  assert.equal(
    await page
      .getByTestId("variant-row")
      .first()
      .getByLabel("Stock", { exact: true })
      .inputValue(),
    "3",
    "Approval must retain stock saved during review",
  );
  await open(changesPath);
  await page
    .getByRole("region", { name: "Content update history", exact: true })
    .getByText(new RegExp("Applied.*" + newName))
    .waitFor();
  await button("Create content draft").click();
  await page
    .getByLabel("Summary", { exact: true })
    .fill("A second correction that will be withdrawn.");
  await save();
  await submit();
  await button("Withdraw update").click();
  await button("Create content draft").waitFor();
  await page
    .getByRole("region", { name: "Content update history", exact: true })
    .getByText(new RegExp("Withdrawn.*" + newName))
    .waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await button("Create content draft").waitFor();
  await fits(page, 375);
  await fits(page, 1440);
  await open(productPath);
  await page.getByRole("heading", { name: newName, exact: true }).waitFor();
  assert.equal(
    await page
      .getByText("A second correction that will be withdrawn.", { exact: true })
      .count(),
    0,
  );
  if (connected)
    assert.deepEqual(
      fixture.changes.map((row) => row.status),
      ["applied", "withdrawn"],
    );
  console.log(
    `PUBLISHED CONTENT UPDATES PASSED (${connected ? "connected HTTP double" : "demo"}) — private persistence, saved submission, review feedback, correction/resubmission, atomic publication, stock preservation, role isolation, uncertain-ack refresh, withdrawal history and 375/1440px`,
  );
}
