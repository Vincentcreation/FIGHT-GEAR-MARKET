import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceSupport,
  canReadSupport,
  createSupportCase,
  supportIsActive,
  validateSupportInput,
  type SupportInput,
  type SupportCommand,
} from "../src/lib/support";
import type { DeliveryRequest } from "../src/lib/delivery";

const buyer = { id: "buyer" };
const supplier = { id: "supplier", role: "supplier" as const, brandId: "nak" };
const admin = { id: "admin", role: "admin" as const };
const order = {
  id: "11111111-1111-4111-8111-111111111111",
  buyerId: "buyer",
  brandId: "nak",
  status: "delivered",
  simulation: true,
  items: [
    {
      productId: "gloves",
      variantId: "12",
      quantity: 2,
      productName: "Demo gloves",
      variantLabel: "12 oz",
      sku: "DEMO-12",
      unitPriceUsd: 79.99,
      lineTotalUsd: 159.98,
    },
  ],
} as DeliveryRequest;
const input: SupportInput = {
  id: "22222222-2222-4222-8222-222222222222",
  deliveryId: order.id,
  kind: "return",
  reason: "size_fit",
  description: "Sample gear needs a different fit.",
  items: [{ productId: "gloves", variantId: "12", quantity: 1 }],
};
const now = new Date("2026-12-20T12:00:00Z");
const create = () => createSupportCase(input, buyer, order, [], now);
const step = (
  support: ReturnType<typeof create>,
  actor: typeof buyer,
  command: SupportCommand,
) => advanceSupport(support, actor, support.revision, command, now);

test("Return snapshots use the original order, not client prices or current stock", () => {
  const result = createSupportCase(
    {
      ...input,
      items: [
        {
          ...input.items[0],
          unitPriceUsd: 0.01,
        } as SupportInput["items"][number],
      ],
    },
    buyer,
    order,
    [],
    now,
  );
  assert.equal(result.items[0].unitPriceUsd, 79.99);
  assert.equal(result.items[0].lineTotalUsd, 79.99);
  assert.equal(result.items[0].quantity, 1);
  assert.equal(result.buyerId, buyer.id);
  assert.equal(result.brandId, "nak");
  assert.equal(result.simulation, true);
});
test("Auth-only buyer, brand supplier and admin have access; outsiders do not", () => {
  const result = create();
  assert(canReadSupport(result, buyer));
  assert(canReadSupport(result, supplier));
  assert(canReadSupport(result, admin));
  assert(!canReadSupport(result, null));
  assert(!canReadSupport(result, { id: "outsider" }));
  assert(
    !canReadSupport(result, { id: "other", role: "supplier", brandId: "siam" }),
  );
  assert.throws(() =>
    step(
      result,
      { id: "outsider" },
      { action: "reply", data: { message: "Foreign reply" } },
    ),
  );
});
test("Only the order buyer can start a case", () => {
  assert.throws(() => createSupportCase(input, supplier, order, [], now));
  assert.throws(() => createSupportCase(input, admin, order, [], now));
  assert.throws(() =>
    createSupportCase(
      { ...input, deliveryId: "33333333-3333-4333-8333-333333333333" },
      buyer,
      order,
      [],
      now,
    ),
  );
});
test("Return requires received order; issues work after acceptance", () => {
  for (const status of [
    "requested",
    "quoted",
    "cancelled",
    "declined",
    "accepted",
    "shipped",
  ] as const)
    assert.throws(() =>
      createSupportCase(input, buyer, { ...order, status }, [], now),
    );
  const issue = { ...input, kind: "issue" as const, items: [] };
  assert.equal(
    createSupportCase(issue, buyer, { ...order, status: "accepted" }, [], now)
      .items[0].quantity,
    2,
  );
  assert.throws(() =>
    createSupportCase(issue, buyer, { ...order, status: "quoted" }, [], now),
  );
});
test("Identity replay and concurrent active cases are rejected; closed cases permit a fresh ID", () => {
  const original = create();
  assert.throws(() =>
    createSupportCase(
      { ...input, id: "33333333-3333-4333-8333-333333333333" },
      buyer,
      order,
      [original],
      now,
    ),
  );
  const closed = step(original, buyer, { action: "withdraw" });
  assert(!supportIsActive(closed));
  assert.throws(() => createSupportCase(input, buyer, order, [closed], now));
  assert.equal(
    createSupportCase(
      { ...input, id: "33333333-3333-4333-8333-333333333333" },
      buyer,
      order,
      [closed],
      now,
    ).status,
    "open",
  );
});
test("Supplier information request and buyer reply advance review with immutable messages", () => {
  const original = create();
  const waiting = step(original, supplier, {
    action: "request_info",
    data: { message: "Please clarify the sample fit issue." },
  });
  assert.equal(waiting.status, "waiting_on_buyer");
  const reply = step(waiting, buyer, {
    action: "reply",
    data: { message: "The sample size is too small." },
  });
  assert.equal(reply.status, "under_review");
  assert.equal(reply.history.length, 3);
  assert.equal(original.history.length, 1);
  assert.throws(() =>
    advanceSupport(
      reply,
      supplier,
      1,
      { action: "reply", data: { message: "Stale reply" } },
      now,
    ),
  );
});
test("Complete return and demo refund outcome never alter the original order", () => {
  const before = structuredClone(order);
  let support = create();
  support = step(support, supplier, {
    action: "authorize_return",
    data: {
      message: "Use the fictional demo return process only.",
      shipping: "supplier",
    },
  });
  assert.equal(support.status, "return_authorized");
  assert.equal(support.returnShipping, "supplier");
  support = step(support, buyer, {
    action: "record_return",
    data: { carrier: "Demo Express", trackingNumber: "DEMO-RETURN-1" },
  });
  assert.equal(support.status, "return_in_transit");
  assert.throws(() => step(support, buyer, { action: "withdraw" }));
  support = step(support, supplier, {
    action: "reply",
    data: { message: "Reviewing the fictional return reference." },
  });
  assert.equal(support.status, "return_in_transit");
  support = step(support, supplier, {
    action: "resolve",
    data: {
      message: "Demo refund agreed. No actual money is moved.",
      resolution: "refund_demo",
    },
  });
  assert.equal(support.status, "resolved");
  assert.equal(support.resolution, "refund_demo");
  assert.equal(support.history.length, support.revision);
  assert.deepEqual(order, before);
  assert.throws(() =>
    step(support, buyer, {
      action: "reply",
      data: { message: "Closed reply" },
    }),
  );
});
test("Escalation is buyer-only and once per case; admin can review and resolve", () => {
  const original = create();
  assert.throws(() =>
    step(original, supplier, {
      action: "escalate",
      data: { message: "Escalate this sample case." },
    }),
  );
  const escalated = step(original, buyer, {
    action: "escalate",
    data: { message: "Please review this sample case with FGM." },
  });
  assert(escalated.escalated);
  assert.equal(escalated.status, "open");
  assert.throws(() =>
    step(escalated, buyer, {
      action: "escalate",
      data: { message: "Duplicate review request." },
    }),
  );
  const answered = step(escalated, admin, {
    action: "reply",
    data: { message: "The FGM team has reviewed this demo." },
  });
  assert.equal(answered.history.at(-1)?.author, "admin");
  assert.equal(
    step(answered, admin, {
      action: "resolve",
      data: {
        message: "Sample information provided, no real transaction.",
        resolution: "information",
      },
    }).status,
    "resolved",
  );
});
test("Issue cases cannot become returns and actions respect buyer/staff roles", () => {
  const issue = createSupportCase(
    { ...input, kind: "issue", items: [] },
    buyer,
    order,
    [],
    now,
  );
  for (const [actor, command] of [
    [
      buyer,
      {
        action: "authorize_return",
        data: { message: "Fictional return process.", shipping: "buyer" },
      },
    ],
    [
      supplier,
      {
        action: "authorize_return",
        data: { message: "Fictional return process.", shipping: "buyer" },
      },
    ],
    [
      buyer,
      {
        action: "resolve",
        data: {
          message: "Not authorized to resolve.",
          resolution: "information",
        },
      },
    ],
    [supplier, { action: "withdraw" }],
    [
      buyer,
      {
        action: "record_return",
        data: { carrier: "Demo", trackingNumber: "DEMO" },
      },
    ],
  ] as const)
    assert.throws(() => step(issue, actor, command));
});
test("Reply cap reserves a final resolution slot", () => {
  const full = create();
  full.history = Array.from({ length: 99 }, () => full.history[0]);
  full.revision = 99;
  assert.throws(() =>
    step(full, buyer, { action: "reply", data: { message: "Over the limit" } }),
  );
  const result = step(full, supplier, {
    action: "resolve",
    data: {
      resolution: "information",
      message: "The demo case is now resolved.",
    },
  });
  assert.equal(result.history.length, 100);
});
for (const [label, patch] of Object.entries({
  empty: { items: [] },
  duplicate: { items: [input.items[0], input.items[0]] },
  fractional: { items: [{ ...input.items[0], quantity: 1.5 }] },
  tooMany: { items: [{ ...input.items[0], quantity: 100 }] },
  reason: { reason: "unknown" },
  kind: { kind: "unknown" },
  shortDescription: { description: "Short" },
  longDescription: { description: "x".repeat(2001) },
}))
  test("Invalid support input rejected: " + label, () =>
    assert.throws(() =>
      validateSupportInput({ ...input, ...patch } as SupportInput),
    ),
  );
test("Excessive or foreign return items cannot enter the case snapshot", () => {
  for (const items of [
    [{ ...input.items[0], quantity: 3 }],
    [{ ...input.items[0], productId: "foreign" }],
  ])
    assert.throws(() =>
      createSupportCase({ ...input, items }, buyer, order, [], now),
    );
});
test("Empty replies, missing return cost responsibility and real-looking unsupported outcomes fail", () => {
  assert.throws(() =>
    step(create(), buyer, { action: "reply", data: { message: " " } }),
  );
  assert.throws(() =>
    step(create(), supplier, {
      action: "authorize_return",
      data: { message: "Fictional return process.", shipping: "unknown" },
    } as unknown as SupportCommand),
  );
  assert.throws(() =>
    step(create(), supplier, {
      action: "resolve",
      data: {
        message: "This must remain a demo.",
        resolution: "refund_processed",
      },
    } as unknown as SupportCommand),
  );
});
