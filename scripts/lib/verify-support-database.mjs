export async function verifySupportDatabase({
  db,
  ok,
  denied,
  buyer,
  supplier,
  other,
  admin,
  stranger,
  anon,
  deliveryId,
  buyerId,
  deliveryCreate,
  deliveryAction,
  cancelId,
}) {
  const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const second = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const third = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const selected = [
    {
      productId: "delivery-gloves",
      variantId: "12",
      quantity: 1,
      unitPriceUsd: 0.01,
    },
  ];
  const create = (
    caseId = id,
    kind = "return",
    items = selected,
    order = deliveryId,
    reason = "size_fit",
    description = "Sample gear does not fit as expected.",
  ) =>
    db.query("select * from create_support_case($1,$2,$3,$4,$5,$6::jsonb)", [
      caseId,
      order,
      kind,
      reason,
      description,
      JSON.stringify(items),
    ]);
  const action = (name, revision, data = {}, caseId = id) =>
    db.query("select * from advance_support_case($1,$2,$3,$4::jsonb)", [
      caseId,
      revision,
      name,
      JSON.stringify(data),
    ]);
  const read = () => db.query("select * from marketplace_support_cases");
  await denied(() => anon(read), "anonymous support conversations");
  await denied(() => anon(() => create()), "anonymous support creation");
  for (const actor of [supplier, other, admin, stranger])
    await denied(
      () => actor(() => create()),
      "opening a case for another buyer",
    );
  await denied(
    () => buyer(() => create(id, "issue", [], cancelId)),
    "support for a cancelled/unconfirmed demo order",
  );
  for (const [kind, items, reason, description] of [
    ["return", [], "size_fit", "Sample gear does not fit."],
    [
      "return",
      [selected[0], selected[0]],
      "size_fit",
      "Sample gear does not fit.",
    ],
    [
      "return",
      [{ ...selected[0], quantity: 3 }],
      "size_fit",
      "Sample gear does not fit.",
    ],
    [
      "return",
      [{ ...selected[0], quantity: 1.5 }],
      "size_fit",
      "Sample gear does not fit.",
    ],
    [
      "return",
      [{ ...selected[0], quantity: -1 }],
      "size_fit",
      "Sample gear does not fit.",
    ],
    [
      "return",
      [{ ...selected[0], productId: "foreign" }],
      "size_fit",
      "Sample gear does not fit.",
    ],
    ["issue", selected, "other", "Sample question for supplier."],
    ["unknown", selected, "other", "Sample question for supplier."],
    ["return", selected, "unknown", "Sample gear does not fit."],
    ["return", selected, "size_fit", "Short"],
    ["return", selected, "size_fit", "x".repeat(2001)],
  ])
    await denied(
      () =>
        buyer(() => create(id, kind, items, deliveryId, reason, description)),
      "invalid support input or return selection",
    );
  const earlyOrder = "77777777-7777-4777-8777-777777777777";
  await buyer(() => deliveryCreate(earlyOrder));
  await denied(
    () => buyer(() => create(id, "issue", [], earlyOrder)),
    "support before demo acceptance",
  );
  await supplier(() =>
    deliveryAction(
      "quote",
      1,
      {
        shippingUsd: 20,
        carrier: "Demo",
        etaMinDays: 5,
        etaMaxDays: 10,
        validDays: 7,
        dutiesNote: "Demo charges excluded.",
        note: "",
      },
      earlyOrder,
    ),
  );
  await buyer(() => deliveryAction("accept", 2, {}, earlyOrder));
  await denied(
    () => buyer(() => create(id, "return", selected, earlyOrder)),
    "return before receipt",
  );
  // Return snapshots must survive current stock becoming unavailable.
  await supplier(() =>
    db.query(
      "update marketplace_listings set variants=$1::jsonb where id='delivery-gloves'",
      [
        JSON.stringify([
          { id: "12", label: "12 oz", sku: "TEST-12", priceUsd: 80, stock: 0 },
        ]),
      ],
    ),
  );
  const originalOrder = (
    await buyer(() =>
      db.query("select * from marketplace_delivery_requests where id=$1", [
        deliveryId,
      ]),
    )
  ).rows[0];
  let row = (await buyer(() => create())).rows[0];
  ok(
    row.buyer_id === buyerId &&
      row.brand_id === "brand-nak-muay-forge" &&
      row.simulation &&
      row.status === "open",
    "Support derives buyer/brand from a received simulated order",
  );
  ok(
    row.items[0].quantity === 1 &&
      row.items[0].unitPriceUsd === 80 &&
      row.items[0].lineTotalUsd === 80,
    "Return snapshot uses original USD prices and caps quantities, even at zero current stock",
  );
  ok(
    row.history.length === 1 &&
      row.history[0].author === "buyer" &&
      row.selected_items.length === 0,
    "Only canonical items and the initial buyer message are retained",
  );
  ok(
    (await supplier(read)).rows.length === 1 &&
      (await admin(read)).rows.length === 1,
    "Owning supplier and admin can read support",
  );
  ok(
    (await other(read)).rows.length === 0 &&
      (await stranger(read)).rows.length === 0,
    "Foreign supplier and unrelated buyer cannot read support",
  );
  await denied(() => buyer(() => create()), "support UUID replay");
  await denied(
    () => buyer(() => create(second)),
    "second active case for the same order",
  );
  for (const column of [
    "buyer_id",
    "brand_id",
    "delivery_id",
    "kind",
    "items",
    "status",
    "history",
    "revision",
    "resolution",
    "simulation",
    "escalated",
    "return_instructions",
    "return_tracking",
  ])
    await denied(
      () =>
        buyer(() =>
          db.query(
            `update marketplace_support_cases set ${column}=${column} where id=$1`,
            [id],
          ),
        ),
      "raw support update: " + column,
    );
  await denied(
    () =>
      buyer(() =>
        db.query(
          "insert into marketplace_support_cases (id,delivery_id,buyer_id,brand_id,kind,reason,description) values ($1,$2,$3,'brand-nak-muay-forge','issue','other','Forged support ownership')",
          [second, deliveryId, buyerId],
        ),
      ),
    "explicit ownership insertion",
  );
  await denied(
    () =>
      buyer(() =>
        db.query("delete from marketplace_support_cases where id=$1", [id]),
      ),
    "deleting support history",
  );
  await denied(
    () => other(() => action("reply", 1, { message: "Foreign reply" })),
    "foreign supplier command",
  );
  await denied(
    () => stranger(() => action("reply", 1, { message: "Foreign reply" })),
    "unrelated buyer command",
  );
  await denied(
    () =>
      buyer(() =>
        action("request_info", 1, {
          message: "Not authorized to request details.",
        }),
      ),
    "buyer impersonating a support reviewer",
  );
  await denied(
    () =>
      buyer(() =>
        action("resolve", 1, {
          message: "Not authorized to resolve.",
          resolution: "refund_demo",
        }),
      ),
    "buyer resolving their case",
  );
  await denied(
    () =>
      buyer(() =>
        action("record_return", 1, { carrier: "Demo", trackingNumber: "DEMO" }),
      ),
    "return tracking before authorization",
  );
  await denied(
    () => supplier(() => action("reply", 1, { message: " " })),
    "empty support message",
  );
  await denied(
    () => supplier(() => action("reply", 1, { message: "x".repeat(2001) })),
    "oversized support message",
  );
  row = (
    await supplier(() =>
      action("reply", 1, {
        message: "We are reviewing your sample fit issue.",
      }),
    )
  ).rows[0];
  ok(
    row.status === "under_review" &&
      row.revision === 2 &&
      row.history[1].author === "supplier",
    "Supplier reply advances review and records the authenticated role",
  );
  await denied(
    () => buyer(() => action("reply", 1, { message: "Stale reply" })),
    "stale support revision",
  );
  row = (
    await supplier(() =>
      action("request_info", 2, {
        message: "Please clarify the sample fit issue.",
      }),
    )
  ).rows[0];
  ok(
    row.status === "waiting_on_buyer",
    "Supplier can request buyer details during review",
  );
  row = (
    await buyer(() =>
      action("reply", 3, { message: "The sample size feels too small." }),
    )
  ).rows[0];
  ok(
    row.status === "under_review" && row.history[3].author === "buyer",
    "Buyer reply returns the case to review",
  );
  await denied(
    () =>
      buyer(() =>
        action("authorize_return", 4, {
          message: "Fictional return instructions.",
          shipping: "supplier",
        }),
      ),
    "buyer authorizing a return",
  );
  await denied(
    () =>
      supplier(() =>
        action("authorize_return", 4, {
          message: "Fictional return instructions.",
          shipping: "unknown",
        }),
      ),
    "missing return-shipping responsibility",
  );
  row = (
    await supplier(() =>
      action("authorize_return", 4, {
        message: "Follow the fictional demo return process only.",
        shipping: "supplier",
      }),
    )
  ).rows[0];
  ok(
    row.status === "return_authorized" &&
      row.return_shipping === "supplier" &&
      row.return_instructions.length > 10,
    "Supplier authorizes a demo return with instructions and cost responsibility",
  );
  await denied(
    () =>
      supplier(() =>
        action("authorize_return", 5, {
          message: "Fictional return instructions.",
          shipping: "buyer",
        }),
      ),
    "overwriting return authorization",
  );
  await denied(
    () =>
      supplier(() =>
        action("record_return", 5, { carrier: "Demo", trackingNumber: "DEMO" }),
      ),
    "supplier impersonating buyer return tracking",
  );
  await denied(
    () =>
      buyer(() =>
        action("record_return", 5, { carrier: "Demo", trackingNumber: "" }),
      ),
    "empty return tracking",
  );
  row = (
    await buyer(() =>
      action("escalate", 5, {
        message: "Please review this sample case with FGM.",
      }),
    )
  ).rows[0];
  ok(
    row.escalated && row.status === "return_authorized",
    "Buyer escalation flags the admin queue without changing return progress",
  );
  await denied(
    () =>
      buyer(() =>
        action("escalate", 6, { message: "Duplicate FGM review request." }),
      ),
    "repeated support escalation",
  );
  row = (
    await admin(() =>
      action("reply", 6, { message: "The FGM team reviewed this demo case." }),
    )
  ).rows[0];
  ok(
    row.history[6].author === "admin",
    "FGM admin participation has its own authenticated author label",
  );
  row = (
    await buyer(() =>
      action("record_return", 7, {
        carrier: "Demo Express",
        trackingNumber: "FGM-DEMO-RETURN",
      }),
    )
  ).rows[0];
  ok(
    row.status === "return_in_transit" &&
      row.return_tracking === "FGM-DEMO-RETURN",
    "Buyer records a fictional return reference after authorization",
  );
  await denied(
    () => buyer(() => action("withdraw", 8)),
    "withdrawal after return tracking",
  );
  await denied(
    () =>
      supplier(() =>
        action("request_info", 8, { message: "Cannot reset transit status." }),
      ),
    "return progress reset via information request",
  );
  await denied(
    () =>
      supplier(() =>
        action("resolve", 8, {
          message: "Only demo outcomes are allowed.",
          resolution: "refund_processed",
        }),
      ),
    "unsupported real-payment-looking outcome",
  );
  row = (
    await supplier(() =>
      action("resolve", 8, {
        message: "Demo refund agreed; no money is actually moved.",
        resolution: "refund_demo",
      }),
    )
  ).rows[0];
  ok(
    row.status === "resolved" &&
      row.resolution === "refund_demo" &&
      row.history.length === 9 &&
      row.revision === 9,
    "Supplier records a demo outcome and closes immutable conversation history",
  );
  await denied(
    () => buyer(() => action("reply", 9, { message: "Closed reply" })),
    "closed support edits",
  );
  await denied(
    () =>
      admin(() =>
        action("resolve", 9, {
          message: "Repeated outcome.",
          resolution: "information",
        }),
      ),
    "resolution replay",
  );
  const finalOrder = (
    await buyer(() =>
      db.query("select * from marketplace_delivery_requests where id=$1", [
        deliveryId,
      ]),
    )
  ).rows[0];
  ok(
    JSON.stringify(originalOrder) === JSON.stringify(finalOrder),
    "Support resolution does not mutate the demo order, shipment or prices",
  );
  ok(
    (
      await supplier(() =>
        db.query(
          "select variants from marketplace_listings where id='delivery-gloves'",
        ),
      )
    ).rows[0].variants[0].stock === 0,
    "Demo refund neither restores nor deducts inventory",
  );
  row = (await buyer(() => create(second, "issue", []))).rows[0];
  ok(
    row.items[0].quantity === 2 && row.status === "open",
    "A new case after resolution uses a new ID and the complete original order for issues",
  );
  await denied(
    () =>
      supplier(() =>
        action(
          "authorize_return",
          1,
          {
            message: "Issue cases cannot become returns.",
            shipping: "supplier",
          },
          second,
        ),
      ),
    "authorizing an issue as a return",
  );
  row = (await buyer(() => action("withdraw", 1, {}, second))).rows[0];
  ok(
    row.status === "withdrawn",
    "Buyer can withdraw an active case before return tracking",
  );
  await denied(
    () => buyer(() => create(second, "issue", [])),
    "reusing withdrawn case identity",
  );
  await buyer(() => create(third, "issue", [], earlyOrder));
  // Test-owner fixture fills the thread to its bounded reply limit.
  await db.exec(
    "alter table marketplace_support_cases disable trigger guard_support_case",
  );
  await db.query(
    "update marketplace_support_cases set revision=99,history=$2::jsonb where id=$1",
    [
      third,
      JSON.stringify(
        Array.from({ length: 99 }, () => ({
          action: "open",
          author: "buyer",
          body: "Test fixture at reply limit.",
          at: new Date().toISOString(),
        })),
      ),
    ],
  );
  await db.exec(
    "alter table marketplace_support_cases enable trigger guard_support_case",
  );
  await denied(
    () => buyer(() => action("reply", 99, { message: "Reply cap" }, third)),
    "reply limit overflow",
  );
  row = (
    await admin(() =>
      action(
        "resolve",
        99,
        {
          message: "The team resolves this sample case at the limit.",
          resolution: "information",
        },
        third,
      ),
    )
  ).rows[0];
  ok(
    row.history.length === 100 && row.status === "resolved",
    "A terminal resolution slot remains available at the reply cap",
  );
  const functions = await db.query(
    "select prosecdef,proconfig from pg_proc where proname in ('support_items','guard_support_case','create_support_case','advance_support_case')",
  );
  ok(
    functions.rows.length === 4 &&
      functions.rows.every(
        (row) =>
          !row.prosecdef &&
          row.proconfig.some((setting) => setting.startsWith("search_path=")),
      ),
    "All support functions use caller permissions and a pinned search path",
  );
  const grants = (
    await db.query(`select
    has_table_privilege('anon','marketplace_support_cases','SELECT') as anon_read,
    has_column_privilege('authenticated','marketplace_support_cases','buyer_id','INSERT') as owner_insert,
    has_column_privilege('authenticated','marketplace_support_cases','history','UPDATE') as history_update,
    has_function_privilege('anon','advance_support_case(uuid,integer,text,jsonb)','EXECUTE') as anon_command`)
  ).rows[0];
  ok(
    Object.values(grants).every((value) => value === false),
    "Support table, ownership, history and anonymous commands stay restricted despite permissive defaults",
  );
}
