import assert from "node:assert/strict";

export async function verifyDemoSupport({
  page,
  base,
  requestPath,
  buyer,
  chooseSupplier,
  noOverflow,
}) {
  const go = (path) => page.goto(base + path, { waitUntil: "networkidle" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const status = (text) =>
    page.getByRole("status").filter({ hasText: text }).waitFor();
  await page
    .getByRole("link", { name: "Get help / request a return", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Case type", exact: true })
    .selectOption("return");
  await page
    .getByRole("combobox", { name: "Reason", exact: true })
    .selectOption("size_fit");
  await page
    .getByLabel("Describe the issue", { exact: true })
    .fill("Sample gear needs a different fit. Please review a demo return.");
  await noOverflow();
  await button("Open demo support case").click();
  await status("New case");
  const supportPath = new URL(page.url()).pathname;
  await go("/support/new?order=" + requestPath.split("/").at(-1));
  await page
    .getByRole("heading", { name: "A case is already open", exact: true })
    .waitFor();
  await chooseSupplier("Siam Strike Co.");
  await go(supportPath);
  await page
    .getByRole("heading", { name: "Support case unavailable", exact: true })
    .waitFor();
  await chooseSupplier();
  await go("/supplier/support");
  await page.getByRole("link", { name: "View case", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Reply action", exact: true })
    .selectOption("request_info");
  await page
    .getByLabel("Your reply", { exact: true })
    .fill("Please clarify the sample fit issue for our review.");
  await button("Request buyer details").click();
  await status("Waiting for buyer");
  await buyer();
  await go(supportPath);
  await page
    .getByLabel("Your reply", { exact: true })
    .fill("The sample size is too small for training.");
  await button("Post demo reply").click();
  await status("Under review");
  await page.getByText("Ask FGM to review", { exact: true }).click();
  await page
    .getByLabel("Why do you need an FGM review?", { exact: true })
    .fill("Please review the sample return with the supplier.");
  await button("Request FGM review").click();
  await page.getByText("FGM review requested", { exact: true }).waitFor();
  await go("/portal");
  await page.getByRole("button", { name: /Marketplace Admin/i }).click();
  await page.getByTestId("ops-active-cases").waitFor();
  assert.equal(await page.getByTestId("ops-active-cases").innerText(), "1");
  assert.equal(await page.getByTestId("ops-fgm-reviews").innerText(), "1");
  await go("/admin/support");
  await page
    .getByRole("combobox", { name: "Show cases", exact: true })
    .selectOption("escalated");
  await page.getByRole("link", { name: "View case", exact: true }).click();
  await page
    .getByLabel("Your reply", { exact: true })
    .fill("FGM reviewed this fictional return request.");
  await button("Post demo reply").click();
  await page
    .getByText("FGM reviewed this fictional return request.", { exact: true })
    .waitFor();
  await chooseSupplier();
  await go(supportPath);
  await page.getByText("Authorize a demo return", { exact: true }).click();
  await page
    .getByLabel("Demo return instructions", { exact: true })
    .fill("Follow the fictional return process. Do not ship a real parcel.");
  await page
    .getByRole("combobox", {
      name: "Demo return shipping paid by",
      exact: true,
    })
    .selectOption("supplier");
  await button("Authorize demo return").click();
  await status("Demo return authorized");
  await buyer();
  await go(supportPath);
  await page
    .getByLabel("Demo return carrier", { exact: true })
    .fill("Demo Express");
  await page
    .getByLabel("Demo return tracking reference", { exact: true })
    .fill("FGM-DEMO-RETURN-375");
  await button("Record demo return").click();
  await status("Demo return recorded");
  assert.equal(await button("Confirm withdrawal").count(), 0);
  await noOverflow();
  await chooseSupplier();
  await go(supportPath);
  await page.getByText("Resolve this case", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Demo outcome", exact: true })
    .selectOption("refund_demo");
  await page
    .getByLabel("Resolution explanation", { exact: true })
    .fill("Demo refund agreed for the sample return. No money was moved.");
  await button("Resolve demo case").click();
  await status("Resolved");
  await buyer();
  await go(supportPath);
  await page.getByText("Demo refund agreed", { exact: true }).waitFor();
  assert.equal(await page.locator(".support-conversation li").count(), 8);
  assert.equal(await button("Post demo reply").count(), 0);
  await page.reload({ waitUntil: "networkidle" });
  await status("Resolved");
  await noOverflow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await noOverflow();
  await go(requestPath);
  await status("Marked received");
  await page
    .getByRole("link", { name: "Get help / request a return", exact: true })
    .click();
  await page
    .getByLabel("Describe the issue", { exact: true })
    .fill("Another sample order question for this demo.");
  await button("Open demo support case").click();
  await status("New case");
  await page.getByText("Withdraw this case", { exact: true }).click();
  await button("Confirm withdrawal").click();
  await status("Withdrawn");
  await go("/support");
  assert.equal(
    await page.getByRole("link", { name: "View case", exact: true }).count(),
    2,
  );
  console.log(
    "SUPPORT FLOW PASSED — 375/1440px, canonical return items, private buyer/supplier/admin conversation, details request, FGM escalation, authorization, demo return tracking, simulated outcome, closed history, persistence and withdrawal",
  );
}
