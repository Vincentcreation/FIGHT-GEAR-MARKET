import assert from "node:assert/strict";

export async function verifyListingChangesDatabase({
  db,
  supplier,
  other,
  admin,
  buyer,
  stranger,
  anon,
  ok,
  denied,
  deliveryCreate,
}) {
  const listingId = "content-update-gi";
  const id = "77777777-7777-4777-8777-777777777771";
  const variants = [
    { id: "A1", label: "A1", sku: "CONTENT-A1", priceUsd: 99, stock: 12 },
  ];
  const base = {
    name: "Published test gi",
    summary: "Original summary",
    description: "Original description",
    details: {
      specifications: [],
      careInstructions: "Read label",
      fitNotes: "Original fit",
      sizeGuide: null,
    },
  };
  const readListing = () =>
    db.query("select * from marketplace_listings where id=$1", [listingId]);
  const readChange = (ref = id) =>
    db.query("select * from marketplace_listing_changes where id=$1", [ref]);
  const create = (ref = id, target = listingId) =>
    db.query("select * from create_listing_change($1,$2)", [ref, target]);
  const command = (revision, action, data = {}, ref = id) =>
    db.query("select * from advance_listing_change($1,$2,$3,$4::jsonb)", [
      ref,
      revision,
      action,
      JSON.stringify(data),
    ]);
  const insert = await supplier(() =>
    db.query(
      "insert into marketplace_listings(id,slug,brand_id,name,summary,description,category,variant_kind,variants,details) values($1,$1,'brand-nak-muay-forge',$2,$3,$4,'gis','size',$5::jsonb,$6::jsonb) returning *",
      [
        listingId,
        base.name,
        base.summary,
        base.description,
        JSON.stringify(variants),
        JSON.stringify(base.details),
      ],
    ),
  );
  await supplier(() =>
    db.query(
      "update marketplace_listings set status='pending_review' where id=$1",
      [listingId],
    ),
  );
  await admin(() =>
    db.query(
      "select * from review_marketplace_listing($1,2,'published','Reviewed')",
      [listingId],
    ),
  );
  ok(
    insert.rows[0].content_version === 1,
    "New listings start at content version one",
  );
  await denied(() => anon(() => create()), "anonymous content update creation");
  await denied(
    () => buyer(() => create()),
    "buyer creating a supplier content proposal",
  );
  await denied(
    () => other(() => create()),
    "foreign supplier proposing edits to published content",
  );
  await denied(
    () => admin(() => create()),
    "admin impersonating a supplier content draft",
  );
  await denied(
    () => supplier(() => create(id, "bulk-one")),
    "content proposal for a private draft",
  );
  let change = (await supplier(() => create())).rows[0];
  assert.deepEqual(change.base_content, base);
  ok(
    change.brand_id === "brand-nak-muay-forge" &&
      change.created_by === "00000000-0000-4000-8000-000000000001" &&
      change.revision === 1 &&
      change.status === "draft" &&
      change.base_content_version === 1,
    "Proposal ownership, base content, status and revision are derived by PostgreSQL",
  );
  ok(
    (await other(() => readChange())).rows.length === 0 &&
      (await buyer(() => readChange())).rows.length === 0 &&
      (await stranger(() => readChange())).rows.length === 0,
    "Other brands and Auth-only buyers cannot read private proposals",
  );
  ok(
    (await admin(() => readChange())).rows.length === 1,
    "Admin can inspect a supplier content draft",
  );
  await denied(
    () => anon(() => readChange()),
    "anonymous private content proposal reads",
  );
  await denied(
    () => supplier(() => create("77777777-7777-4777-8777-777777777772")),
    "second active proposal for a published product",
  );
  await denied(() => supplier(() => create()), "proposal UUID replay");
  for (const field of [
    "listing_id",
    "brand_id",
    "created_by",
    "base_content_version",
    "base_content",
    "proposed_content",
    "status",
    "revision",
    "review_note",
    "reviewed_by",
    "created_at",
    "submitted_at",
  ])
    await denied(
      () =>
        supplier(() =>
          db.query(
            `update marketplace_listing_changes set ${field}=${field} where id=$1`,
            [id],
          ),
        ),
      "raw content proposal update: " + field,
    );
  await denied(
    () =>
      supplier(() =>
        db.query(
          "insert into marketplace_listing_changes(id,listing_id,status) values('77777777-7777-4777-8777-777777777773',$1,'applied')",
          [listingId],
        ),
      ),
    "forged initial proposal status",
  );
  await denied(
    () =>
      supplier(() =>
        db.query("delete from marketplace_listing_changes where id=$1", [id]),
      ),
    "deleting content review history",
  );
  await denied(
    () => supplier(() => command(1, "submit")),
    "submitting unchanged published content",
  );
  for (const data of [
    null,
    [],
    { revision: "1", action: "withdraw", data: {} },
    { revision: 1, action: "withdraw", data: null },
    { revision: 1, action: "withdraw", data: {}, status: "applied" },
    { revision: 1, action: "unknown", data: {} },
    { revision: 2, action: "withdraw", data: {} },
  ])
    await denied(
      () =>
        supplier(() =>
          db.query(
            "update marketplace_listing_changes set command=$1::jsonb where id=$2",
            [JSON.stringify(data), id],
          ),
        ),
      "malformed or stale direct proposal command",
    );
  const proposed = {
    ...structuredClone(base),
    name: "Corrected test gi",
    summary: "Supplier corrected summary",
    details: {
      ...base.details,
      careInstructions: "Cold wash, air dry",
      sizeGuide: {
        basis: "product",
        instructions: "Measure the garment flat",
        columns: [{ name: "Jacket length", unit: "cm" }],
        rows: [{ label: "A1", values: ["75–80"] }],
      },
    },
  };
  for (const content of [
    null,
    [],
    { ...proposed, variants },
    { ...proposed, status: "published" },
    { ...proposed, images: [] },
    { ...proposed, name: " " },
    { ...proposed, summary: "x".repeat(501) },
    { ...proposed, description: "x".repeat(10001) },
    {
      ...proposed,
      details: {
        ...proposed.details,
        sizeGuide: { ...proposed.details.sizeGuide, rows: [] },
      },
    },
  ])
    await denied(
      () => supplier(() => command(1, "save", { content })),
      "invalid content proposal payload",
    );
  change = (await supplier(() => command(1, "save", { content: proposed })))
    .rows[0];
  ok(
    change.revision === 2 && change.proposed_content.name === proposed.name,
    "Supplier saves a validated private proposal",
  );
  ok(
    (await anon(readListing)).rows[0].name === base.name,
    "Saving a proposal does not replace the public product",
  );
  await denied(
    () => supplier(() => command(1, "submit")),
    "stale proposal revision",
  );
  await denied(
    () => other(() => command(2, "submit")),
    "foreign supplier content command",
  );
  await denied(
    () => buyer(() => command(2, "submit")),
    "Auth-only buyer content command",
  );
  await denied(
    () => admin(() => command(2, "submit")),
    "admin submitting a supplier draft",
  );
  change = (await supplier(() => command(2, "submit"))).rows[0];
  ok(
    change.status === "pending_review" && !!change.submitted_at,
    "Supplier submits the saved proposal for review",
  );
  await denied(
    () => supplier(() => command(3, "save", { content: proposed })),
    "changing content while in review",
  );
  await denied(
    () => supplier(() => command(3, "approve")),
    "supplier approving its content update",
  );
  await denied(
    () => supplier(() => command(3, "reject", { note: "Fake review" })),
    "supplier impersonating an admin reviewer",
  );
  for (const note of ["", " ", "x".repeat(2001), null])
    await denied(
      () => admin(() => command(3, "reject", { note })),
      "invalid content review note",
    );
  change = (
    await admin(() =>
      command(3, "reject", { note: "Confirm garment measurements" }),
    )
  ).rows[0];
  ok(
    change.status === "rejected" &&
      change.reviewed_by === "00000000-0000-4000-8000-000000000003" &&
      change.review_note === "Confirm garment measurements",
    "Admin requests actionable changes without publishing them",
  );
  ok(
    (await anon(readListing)).rows[0].name === base.name,
    "Rejected content leaves the published version available",
  );
  const confirmed = {
    ...proposed,
    description: "Measurements confirmed for this exact product",
  };
  change = (await supplier(() => command(4, "save", { content: confirmed })))
    .rows[0];
  change = (await supplier(() => command(5, "submit"))).rows[0];
  ok(
    change.status === "pending_review" &&
      change.revision === 6 &&
      change.review_note === "Confirm garment measurements",
    "Corrected content resubmits with the previous decision note intact",
  );
  const oldOrder = (
    await buyer(() =>
      deliveryCreate("77777777-7777-4777-8777-777777777781", [
        { productId: listingId, variantId: "A1", quantity: 1 },
      ]),
    )
  ).rows[0];
  const currentVariants = [{ ...variants[0], stock: 4 }];
  await supplier(() =>
    db.query("update marketplace_listings set variants=$1::jsonb where id=$2", [
      JSON.stringify(currentVariants),
      listingId,
    ]),
  );
  const beforeApproval = (await anon(readListing)).rows[0];
  ok(
    beforeApproval.content_version === 1 &&
      beforeApproval.variants[0].stock === 4,
    "Stock can change during content review without invalidating its base content version",
  );
  await denied(
    () =>
      admin(() =>
        db.query(
          "update marketplace_listings set name='Unreviewed replacement' where id=$1",
          [listingId],
        ),
      ),
    "admin directly overwriting a published product",
  );
  await denied(
    () =>
      admin(() =>
        db.query(
          "update marketplace_listings set content_command=jsonb_build_object('changeId',$1::text,'revision',6) where id=$2",
          [id, listingId],
        ),
      ),
    "applying a pending rather than approved proposal",
  );
  // Simulate a publication-side failure: the proposal decision must roll back too.
  await db.exec(`create function public.test_fail_content_publication() returns trigger language plpgsql as $$ begin if new.id='content-update-gi' then raise exception 'Fixture publication failure'; end if; return new; end $$;
    create trigger test_fail_content_publication after update on marketplace_listings for each row execute function public.test_fail_content_publication();`);
  await denied(
    () => admin(() => command(6, "approve", { note: "Approved" })),
    "publication failure rolls back the decision",
  );
  ok(
    (await supplier(() => readChange())).rows[0].status === "pending_review" &&
      (await anon(readListing)).rows[0].name === base.name,
    "Failed publication leaves both proposal and live product unchanged",
  );
  await db.exec(
    "drop trigger test_fail_content_publication on marketplace_listings; drop function public.test_fail_content_publication();",
  );
  change = (
    await admin(() => command(6, "approve", { note: "Approved measurements" }))
  ).rows[0];
  const afterApproval = (await anon(readListing)).rows[0];
  assert.deepEqual(afterApproval.details, confirmed.details);
  ok(
    change.status === "applied" &&
      change.revision === 7 &&
      afterApproval.name === confirmed.name &&
      afterApproval.description === confirmed.description &&
      afterApproval.content_version === 2,
    "Admin approval atomically publishes reviewed texts and structured sizing",
  );
  for (const key of [
    "id",
    "slug",
    "brand_id",
    "category",
    "variant_kind",
    "variants",
    "images",
    "color",
    "status",
    "created_at",
  ])
    assert.deepEqual(afterApproval[key], beforeApproval[key]);
  ok(
    afterApproval.variants[0].stock === 4 &&
      afterApproval.revision === beforeApproval.revision + 1,
    "Publication preserves the current stock, prices, SKUs, photos and product identity",
  );
  const retained = (
    await buyer(() =>
      db.query("select * from marketplace_delivery_requests where id=$1", [
        oldOrder.id,
      ]),
    )
  ).rows[0];
  assert.deepEqual(retained.items, oldOrder.items);
  const newOrder = (
    await buyer(() =>
      deliveryCreate("77777777-7777-4777-8777-777777777782", [
        { productId: listingId, variantId: "A1", quantity: 1 },
      ]),
    )
  ).rows[0];
  ok(
    oldOrder.items[0].productName === base.name &&
      newOrder.items[0].productName === confirmed.name,
    "Old order item snapshots remain unchanged while new requests use the approved name",
  );
  await denied(
    () => admin(() => command(7, "approve")),
    "replaying an applied proposal decision",
  );
  await denied(
    () => supplier(() => command(7, "withdraw")),
    "withdrawing applied review history",
  );
  await denied(
    () =>
      admin(() =>
        db.query(
          "update marketplace_listings set content_command=jsonb_build_object('changeId',$1::text,'revision',7) where id=$2",
          [id, listingId],
        ),
      ),
    "replaying an applied content command against a new content version",
  );
  const secondId = "77777777-7777-4777-8777-777777777772";
  change = (await supplier(() => create(secondId))).rows[0];
  ok(
    change.base_content_version === 2 &&
      change.base_content.name === confirmed.name,
    "A new proposal starts from the newly approved content",
  );
  await supplier(() =>
    command(
      1,
      "save",
      { content: { ...confirmed, name: "A newer correction" } },
      secondId,
    ),
  );
  await supplier(() => command(2, "submit", {}, secondId));
  // Privileged maintenance is outside the proposal workflow; stale content still must not overwrite it.
  await db.exec(
    "alter table marketplace_listings disable trigger guard_marketplace_listing",
  );
  await db.query(
    "update marketplace_listings set content_version=3,name='Maintenance correction' where id=$1",
    [listingId],
  );
  await db.exec(
    "alter table marketplace_listings enable trigger guard_marketplace_listing",
  );
  await denied(
    () => admin(() => command(3, "approve", {}, secondId)),
    "approving stale published content",
  );
  ok(
    (await supplier(() => readChange(secondId))).rows[0].status ===
      "pending_review" &&
      (await anon(readListing)).rows[0].name === "Maintenance correction",
    "A stale approval changes neither the proposal nor the current product",
  );
  await admin(() =>
    command(
      3,
      "reject",
      { note: "Withdraw and start from the current product" },
      secondId,
    ),
  );
  await denied(
    () => supplier(() => command(4, "submit", {}, secondId)),
    "resubmitting a stale proposal",
  );
  change = (await supplier(() => command(4, "withdraw", {}, secondId))).rows[0];
  ok(
    change.status === "withdrawn" &&
      change.review_note.includes("current product"),
    "Supplier can close a stale proposal while retaining its decision history",
  );
  await denied(
    () => supplier(() => command(5, "save", { content: confirmed }, secondId)),
    "editing a withdrawn proposal",
  );
  await denied(
    () => supplier(() => create(secondId)),
    "reusing a withdrawn proposal UUID",
  );
  const thirdId = "77777777-7777-4777-8777-777777777773";
  await supplier(() => create(thirdId));
  await supplier(() => command(1, "withdraw", {}, thirdId));
  ok(
    (await supplier(() => readChange(thirdId))).rows[0].status === "withdrawn",
    "A supplier can withdraw an untouched content draft",
  );
  const fourthId = "77777777-7777-4777-8777-777777777774";
  await supplier(() => create(fourthId));
  await supplier(() =>
    command(
      1,
      "save",
      { content: { ...confirmed, name: "Withdraw this pending draft" } },
      fourthId,
    ),
  );
  await supplier(() => command(2, "submit", {}, fourthId));
  await supplier(() => command(3, "withdraw", {}, fourthId));
  await denied(
    () => admin(() => command(4, "approve", {}, fourthId)),
    "approving a supplier-withdrawn pending proposal",
  );
  ok(
    (await anon(readListing)).rows[0].name === "Maintenance correction",
    "Withdrawing a pending update preserves the public product",
  );
  const grants = (
    await db.query(`select has_table_privilege('anon','marketplace_listing_changes','SELECT') as anon_read,
    has_column_privilege('authenticated','marketplace_listing_changes','brand_id','INSERT') as forge_brand,
    has_column_privilege('authenticated','marketplace_listing_changes','status','UPDATE') as raw_status,
    has_table_privilege('authenticated','marketplace_listing_changes','DELETE') as delete_history,
    has_function_privilege('anon','advance_listing_change(uuid,integer,text,jsonb)','EXECUTE') as anon_command`)
  ).rows[0];
  ok(
    Object.values(grants).every((value) => value === false),
    "Private content data and privileged columns stay inaccessible despite permissive fixture defaults",
  );
  const functions = await db.query(
    "select prosecdef,proconfig from pg_proc where proname in ('marketplace_listing_content','valid_marketplace_content','guard_marketplace_listing_change','apply_marketplace_listing_change','create_listing_change','advance_listing_change')",
  );
  ok(
    functions.rows.length === 6 &&
      functions.rows.every(
        (row) =>
          !row.prosecdef &&
          row.proconfig.some((value) => value.startsWith("search_path=")),
      ),
    "Content-update functions use caller permissions and pinned search paths",
  );
}
