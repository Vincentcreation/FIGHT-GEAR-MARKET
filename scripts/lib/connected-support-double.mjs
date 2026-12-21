import assert from "node:assert/strict";

// HTTP fixture for the real connected client. Database authorization is tested
// separately against the migrations in PostgreSQL, not by this test double.
export function createSupportDouble() {
  const cases = [];
  let lostResolution = false;
  const active = (row) => !["resolved", "withdrawn"].includes(row.status);
  return {
    cases,
    loseNextResolution() {
      lostResolution = true;
    },
    async handle({ request, url, method, account, reply, single, deliveries }) {
      assert(account, "Support requests require Auth");
      if (url.pathname === "/rest/v1/marketplace_support_cases") {
        assert.equal(method, "GET");
        return reply(
          cases.filter(
            (row) =>
              row.buyer_id === account.user_id ||
              account.role === "admin" ||
              (account.role === "supplier" &&
                account.brand_id === row.brand_id),
          ),
        );
      }
      assert.equal(method, "POST");
      const input = request.postDataJSON();
      if (url.pathname === "/rest/v1/rpc/create_support_case") {
        const order = deliveries.find((row) => row.id === input.p_delivery_id);
        assert(order);
        assert.equal(order.buyer_id, account.user_id);
        assert(["accepted", "shipped", "delivered"].includes(order.status));
        if (
          cases.some(
            (row) =>
              row.id === input.p_id ||
              (row.delivery_id === order.id && active(row)),
          )
        )
          return reply({ code: "23505", message: "Case already exists" }, 409);
        let items = structuredClone(order.items);
        if (input.p_kind === "return") {
          assert.equal(order.status, "delivered");
          items = input.p_items.map((line) => {
            const original = order.items.find(
              (row) =>
                row.productId === line.productId &&
                row.variantId === line.variantId,
            );
            assert(
              original &&
                line.quantity > 0 &&
                line.quantity <= original.quantity,
            );
            return {
              ...original,
              quantity: line.quantity,
              lineTotalUsd:
                Math.round(original.unitPriceUsd * line.quantity * 100) / 100,
            };
          });
        }
        const at = new Date().toISOString();
        const row = {
          id: input.p_id,
          delivery_id: order.id,
          buyer_id: order.buyer_id,
          brand_id: order.brand_id,
          kind: input.p_kind,
          reason: input.p_reason,
          description: input.p_description,
          items,
          status: "open",
          escalated: false,
          return_instructions: "",
          return_shipping: null,
          return_carrier: "",
          return_tracking: "",
          resolution: null,
          history: [
            { action: "open", author: "buyer", body: input.p_description, at },
          ],
          revision: 1,
          created_at: at,
          updated_at: at,
          simulation: true,
        };
        cases.push(row);
        return single(row);
      }
      assert.equal(url.pathname, "/rest/v1/rpc/advance_support_case");
      const row = cases.find((row) => row.id === input.p_id);
      assert(row);
      if (row.revision !== input.p_revision)
        return reply(
          {
            code: "P0001",
            message: "This case changed. Refresh before trying again.",
          },
          400,
        );
      assert(active(row));
      const buyer = row.buyer_id === account.user_id;
      const staff =
        account.role === "admin" ||
        (account.role === "supplier" && row.brand_id === account.brand_id);
      assert(buyer || staff);
      const data = input.p_data;
      let author =
        account.role === "admin" ? "admin" : staff ? "supplier" : "buyer";
      let body = data.message;
      switch (input.p_action) {
        case "reply":
          if (
            (buyer && row.status === "waiting_on_buyer") ||
            (staff && row.status === "open")
          )
            row.status = "under_review";
          break;
        case "request_info":
          assert(staff);
          row.status = "waiting_on_buyer";
          break;
        case "authorize_return":
          assert(staff);
          assert.equal(row.kind, "return");
          Object.assign(row, {
            status: "return_authorized",
            return_instructions: data.message,
            return_shipping: data.shipping,
          });
          break;
        case "record_return":
          assert(buyer);
          assert.equal(row.status, "return_authorized");
          Object.assign(row, {
            status: "return_in_transit",
            return_carrier: data.carrier,
            return_tracking: data.trackingNumber,
          });
          author = "buyer";
          body = "Buyer recorded a fictional return tracking reference.";
          break;
        case "escalate":
          assert(buyer);
          assert(!row.escalated);
          row.escalated = true;
          author = "buyer";
          break;
        case "resolve":
          assert(staff);
          Object.assign(row, {
            status: "resolved",
            resolution: data.resolution,
          });
          break;
        case "withdraw":
          assert(buyer);
          row.status = "withdrawn";
          author = "buyer";
          body = "Buyer withdrew this demo case.";
          break;
        default:
          throw new Error("Unexpected support test action");
      }
      row.revision++;
      row.updated_at = new Date().toISOString();
      row.history.push({
        action: input.p_action,
        author,
        body,
        at: row.updated_at,
      });
      if (lostResolution && input.p_action === "resolve") {
        lostResolution = false;
        return reply({ message: "Test lost resolution acknowledgement" }, 503);
      }
      return single(row);
    },
  };
}

export async function verifyConnectedSupport({
  buyer,
  supplier,
  other,
  admin,
  base,
  requestPath,
  supportDouble,
  deliveries,
  listings,
}) {
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  const go = (page, path) =>
    page.goto(base + path, { waitUntil: "networkidle" });
  const status = (page, text) =>
    page.getByRole("status").filter({ hasText: text }).waitFor();
  const orderBefore = structuredClone(deliveries[0]);
  const stockBefore = structuredClone(
    listings.map((row) => ({ id: row.id, variants: row.variants })),
  );
  await buyer
    .getByRole("link", { name: "Get help / request a return", exact: true })
    .click();
  await buyer
    .getByRole("combobox", { name: "Case type", exact: true })
    .selectOption("return");
  await buyer
    .getByRole("combobox", { name: "Reason", exact: true })
    .selectOption("size_fit");
  await buyer
    .getByLabel("Describe the issue", { exact: true })
    .fill("This sample gi needs a different fit. Please review a demo return.");
  await button(buyer, "Open demo support case").click();
  await status(buyer, "New case");
  const supportPath = new URL(buyer.url()).pathname;
  assert.equal(supportDouble.cases.length, 1);
  assert.equal(
    supportDouble.cases[0].items[0].unitPriceUsd,
    deliveries[0].items[0].unitPriceUsd,
  );
  await go(buyer, "/support/new?order=" + deliveries[0].id);
  await buyer
    .getByRole("heading", { name: "A case is already open", exact: true })
    .waitFor();
  await go(other, supportPath);
  await other
    .getByRole("heading", { name: "Support case unavailable", exact: true })
    .waitFor();
  await go(supplier, "/supplier/support");
  await supplier.getByRole("link", { name: "View case", exact: true }).click();
  await supplier
    .getByRole("combobox", { name: "Reply action", exact: true })
    .selectOption("request_info");
  await supplier
    .getByLabel("Your reply", { exact: true })
    .fill("Please explain the sample fit issue before we review the return.");
  await button(supplier, "Request buyer details").click();
  await status(supplier, "Waiting for buyer");
  await go(buyer, supportPath);
  await buyer
    .getByLabel("Your reply", { exact: true })
    .fill("The sample gi is too small for training.");
  await button(buyer, "Post demo reply").click();
  await status(buyer, "Under review");
  await buyer.getByText("Ask FGM to review", { exact: true }).click();
  await buyer
    .getByLabel("Why do you need an FGM review?", { exact: true })
    .fill("Please review the sample return process with the supplier.");
  await button(buyer, "Request FGM review").click();
  await buyer.getByText("FGM review requested", { exact: true }).waitFor();
  await go(admin, "/admin/support");
  await admin
    .getByRole("combobox", { name: "Show cases", exact: true })
    .selectOption("escalated");
  await admin.getByRole("link", { name: "View case", exact: true }).click();
  await admin
    .getByLabel("Your reply", { exact: true })
    .fill("FGM reviewed the fictional return request.");
  await button(admin, "Post demo reply").click();
  await admin
    .getByText("FGM reviewed the fictional return request.", { exact: true })
    .waitFor();
  await go(supplier, supportPath);
  await supplier.getByText("Authorize a demo return", { exact: true }).click();
  await supplier
    .getByLabel("Demo return instructions", { exact: true })
    .fill(
      "Use the fictional return process. No real parcel should be shipped.",
    );
  await supplier
    .getByRole("combobox", {
      name: "Demo return shipping paid by",
      exact: true,
    })
    .selectOption("supplier");
  await button(supplier, "Authorize demo return").click();
  await status(supplier, "Demo return authorized");
  await go(buyer, supportPath);
  await buyer
    .getByLabel("Demo return carrier", { exact: true })
    .fill("Demo Express");
  await buyer
    .getByLabel("Demo return tracking reference", { exact: true })
    .fill("FGM-CONNECTED-DEMO-RETURN");
  await button(buyer, "Record demo return").click();
  await status(buyer, "Demo return recorded");
  await go(supplier, supportPath);
  await supplier.getByText("Resolve this case", { exact: true }).click();
  await supplier
    .getByRole("combobox", { name: "Demo outcome", exact: true })
    .selectOption("refund_demo");
  await supplier
    .getByLabel("Resolution explanation", { exact: true })
    .fill("Demo refund agreed for sample gear. No money is moved.");
  supportDouble.loseNextResolution();
  await button(supplier, "Resolve demo case").click();
  await supplier
    .getByRole("alert")
    .filter({ hasText: /This change could not be confirmed|This case changed/ })
    .waitFor();
  assert.equal(supportDouble.cases[0].status, "resolved");
  assert.equal(
    supportDouble.cases[0].history.length,
    8,
    "Lost resolution acknowledgement must not duplicate an outcome",
  );
  await button(supplier, "Refresh support cases").click();
  await status(supplier, "Resolved");
  assert.equal(await button(supplier, "Resolve demo case").count(), 0);
  await go(buyer, supportPath);
  await status(buyer, "Resolved");
  await buyer.getByText("Demo refund agreed", { exact: true }).waitFor();
  assert.equal(await buyer.locator(".support-conversation li").count(), 8);
  assert.equal(await button(buyer, "Post demo reply").count(), 0);
  assert(
    await buyer.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Connected support detail fits mobile",
  );
  assert.deepEqual(
    deliveries[0],
    orderBefore,
    "Support leaves original order untouched",
  );
  assert.deepEqual(
    listings.map((row) => ({ id: row.id, variants: row.variants })),
    stockBefore,
    "Simulated resolution does not alter inventory",
  );
  await go(buyer, requestPath);
  await status(buyer, "Marked received");
  await buyer
    .getByRole("link", { name: "Get help / request a return", exact: true })
    .click();
  await buyer
    .getByLabel("Describe the issue", { exact: true })
    .fill("Another fictional question about the demo order.");
  await button(buyer, "Open demo support case").click();
  await status(buyer, "New case");
  await buyer.getByText("Withdraw this case", { exact: true }).click();
  await button(buyer, "Confirm withdrawal").click();
  await status(buyer, "Withdrawn");
  assert.equal(supportDouble.cases.length, 2);
  console.log(
    "CONNECTED SUPPORT PASSED — private role contexts, review and replies, escalation, return authorization/tracking, lost outcome acknowledgement, no payment or stock side effects, and withdrawal",
  );
}
