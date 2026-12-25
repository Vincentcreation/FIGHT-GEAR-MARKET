import assert from "node:assert/strict";

export async function verifyListingVisibilityDatabase({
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
  deliveryAction,
}) {
  const id = "visibility-gloves",
    changeId = "88888888-8888-4888-8888-888888888881";
  const photo =
    "brand-nak-muay-forge/visibility-gloves/88888888-8888-4888-8888-888888888882.webp";
  const variants = [
    { id: "12", label: "12 oz", sku: "VIS-12", priceUsd: 80, stock: 10 },
  ];
  const read = () =>
    db.query("select * from marketplace_listings where id=$1", [id]);
  const photos = () =>
    db.query("select * from storage.objects where name=$1", [photo]);
  const visibility = (revision, paused) =>
    db.query("select * from set_listing_visibility($1,$2,$3)", [
      id,
      revision,
      paused,
    ]);
  const command = (revision, action, data = {}) =>
    db.query("select * from advance_listing_change($1,$2,$3,$4::jsonb)", [
      changeId,
      revision,
      action,
      JSON.stringify(data),
    ]);
  await supplier(() =>
    db.query(
      "insert into marketplace_listings(id,slug,brand_id,name,category,variant_kind,variants) values($1,$1,'brand-nak-muay-forge','Visibility gloves','gloves','weight',$2::jsonb)",
      [id, JSON.stringify(variants)],
    ),
  );
  await denied(
    () => supplier(() => visibility(1, true)),
    "pausing an unreviewed draft through the RPC",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          'insert into marketplace_listings(id,slug,brand_id,name,category,variant_kind,variants,paused) values(\'hidden-insert\',\'hidden-insert\',\'brand-nak-muay-forge\',\'Forged pause\',\'gloves\',\'weight\',\'[{"id":"12","label":"12 oz","sku":"T12","stock":1,"priceUsd":80}]\',true)',
        ),
      ),
    "creating a draft with a forged pause flag",
  );
  await supplier(() =>
    db.query(
      "insert into storage.objects(bucket_id,name) values('fgm-product-photos',$1)",
      [photo],
    ),
  );
  await supplier(() =>
    db.query("update marketplace_listings set images=$1::jsonb where id=$2", [
      JSON.stringify([{ path: photo, alt: "Demo photo" }]),
      id,
    ]),
  );
  await supplier(() =>
    db.query(
      "update marketplace_listings set status='pending_review' where id=$1",
      [id],
    ),
  );
  await denied(
    () => supplier(() => visibility(3, true)),
    "pausing a product during initial publication review",
  );
  await admin(() =>
    db.query(
      "select * from review_marketplace_listing($1,3,'published','Approved')",
      [id],
    ),
  );
  let row = (await supplier(read)).rows[0];
  ok(
    row.paused === false && row.content_version === 1 && row.revision === 4,
    "Reviewed products initially remain live",
  );
  ok(
    (await anon(read)).rows.length === 1 &&
      (await anon(photos)).rows.length === 1,
    "Live products and attached photos are public",
  );
  for (const actor of [anon, buyer, other, admin])
    await denied(
      () => actor(() => visibility(4, true)),
      "non-owning-supplier changing shop visibility",
    );
  const acceptedId = "88888888-8888-4888-8888-888888888883",
    quotedId = "88888888-8888-4888-8888-888888888884";
  const items = [{ productId: id, variantId: "12", quantity: 1 }];
  const quote = {
    shippingUsd: 20,
    carrier: "Demo Express",
    etaMinDays: 5,
    etaMaxDays: 10,
    validDays: 7,
    dutiesNote: "Demo import charges excluded",
    note: "Fictional quote",
  };
  const original = (await buyer(() => deliveryCreate(acceptedId, items)))
    .rows[0];
  await buyer(() => deliveryCreate(quotedId, items));
  for (const ref of [acceptedId, quotedId])
    await supplier(() => deliveryAction("quote", 1, quote, ref));
  await buyer(() => deliveryAction("accept", 2, {}, acceptedId));
  const proposal = (
    await supplier(() =>
      db.query("select * from create_listing_change($1,$2)", [changeId, id]),
    )
  ).rows[0];
  await supplier(() =>
    command(1, "save", {
      content: {
        ...proposal.proposed_content,
        name: "Reviewed visibility gloves",
      },
    }),
  );
  await supplier(() => command(2, "submit"));
  const beforePause = (await supplier(read)).rows[0];
  row = (await supplier(() => visibility(beforePause.revision, true))).rows[0];
  ok(
    row.paused &&
      row.status === "published" &&
      row.content_version === beforePause.content_version &&
      row.revision === beforePause.revision + 1,
    "Pause preserves publication approval and content version while advancing the row revision",
  );
  for (const field of [
    "id",
    "slug",
    "brand_id",
    "name",
    "summary",
    "description",
    "variants",
    "images",
    "details",
    "created_at",
    "reviewed_at",
  ])
    assert.deepEqual(row[field], beforePause[field]);
  ok(
    true,
    "Visibility commands preserve product content, identity, prices and inventory",
  );
  ok(
    (await anon(read)).rows.length === 0 &&
      (await buyer(read)).rows.length === 0 &&
      (await other(read)).rows.length === 0 &&
      (await stranger(read)).rows.length === 0,
    "Paused rows are hidden from visitors, Auth-only buyers and foreign brands",
  );
  ok(
    (await supplier(read)).rows.length === 1 &&
      (await admin(read)).rows.length === 1,
    "Owning supplier and admin retain paused product access",
  );
  ok(
    (await anon(photos)).rows.length === 0 &&
      (await buyer(photos)).rows.length === 0 &&
      (await other(photos)).rows.length === 0,
    "Paused photos cannot acquire new public read access",
  );
  ok(
    (await supplier(photos)).rows.length === 1 &&
      (await admin(photos)).rows.length === 1,
    "Private photo access remains available to the owning supplier and admin",
  );
  for (const actor of [buyer, supplier])
    await denied(
      () =>
        actor(() =>
          deliveryCreate("88888888-8888-4888-8888-888888888885", items),
        ),
      "new request for a paused product, including by its supplier",
    );
  await denied(
    () => buyer(() => deliveryAction("accept", 2, {}, quotedId)),
    "accepting an earlier quote while its product is paused",
  );
  await denied(
    () => supplier(() => visibility(beforePause.revision, false)),
    "stale visibility revision",
  );
  await denied(
    () => supplier(() => visibility(row.revision, true)),
    "repeating a pause instead of resuming deliberately",
  );
  await denied(
    () =>
      supplier(() =>
        db.query("update marketplace_listings set paused=false where id=$1", [
          id,
        ]),
      ),
    "direct pause-flag write outside a guarded command",
  );
  await denied(
    () =>
      supplier(() =>
        db.query(
          "update marketplace_listings set visibility_command=jsonb_build_object('revision',revision,'paused',false), name='Unreviewed copy' where id=$1",
          [id],
        ),
      ),
    "combining a visibility command with a content overwrite",
  );
  for (const value of [
    null,
    [],
    { revision: row.revision, paused: "false" },
    { revision: row.revision, paused: null },
    { revision: null, paused: false },
    { revision: row.revision - 1, paused: false },
    { revision: row.revision, paused: false, variants },
  ])
    await denied(
      () =>
        supplier(() =>
          db.query(
            "update marketplace_listings set visibility_command=$1::jsonb where id=$2",
            [JSON.stringify(value), id],
          ),
        ),
      "malformed, stale or overbroad visibility command",
    );
  await denied(
    () =>
      supplier(() =>
        db.query(
          "update marketplace_listings set status='draft',paused=false where id=$1",
          [id],
        ),
      ),
    "using pause to reopen reviewed content for unrestricted edits",
  );
  const stock = [{ ...variants[0], stock: 6 }];
  await supplier(() =>
    db.query("update marketplace_listings set variants=$1::jsonb where id=$2", [
      JSON.stringify(stock),
      id,
    ]),
  );
  ok(
    (await supplier(read)).rows[0].paused &&
      (await supplier(read)).rows[0].variants[0].stock === 6,
    "Stock remains editable while the product is paused",
  );
  await admin(() => command(3, "approve", { note: "Approved while paused" }));
  row = (await supplier(read)).rows[0];
  ok(
    row.paused &&
      row.name === "Reviewed visibility gloves" &&
      row.content_version === 2 &&
      row.variants[0].stock === 6,
    "Content approval retains the pause and latest stock",
  );
  ok(
    (await anon(read)).rows.length === 0,
    "An approved correction cannot silently resume a paused product",
  );
  await supplier(() =>
    deliveryAction(
      "ship",
      3,
      { carrier: "Demo Express", trackingNumber: "DEMO-VIS-ONLY" },
      acceptedId,
    ),
  );
  await buyer(() => deliveryAction("receive", 4, {}, acceptedId));
  const retained = (
    await buyer(() =>
      db.query("select * from marketplace_delivery_requests where id=$1", [
        acceptedId,
      ]),
    )
  ).rows[0];
  assert.deepEqual(retained.items, original.items);
  ok(
    retained.status === "delivered",
    "An already accepted order can ship and be received while its product is paused",
  );
  const supportId = "88888888-8888-4888-8888-888888888886";
  const support = await buyer(() =>
    db.query(
      "select * from create_support_case($1,$2,'return','size_fit','Please review the fit of this fictional order.',$3::jsonb)",
      [supportId, acceptedId, JSON.stringify(items)],
    ),
  );
  ok(
    support.rows.length === 1 &&
      support.rows[0].items[0].productName === "Visibility gloves",
    "A return after receipt derives original items even while current catalog content is paused",
  );
  const beforeResume = (await supplier(read)).rows[0];
  row = (await supplier(() => visibility(beforeResume.revision, false)))
    .rows[0];
  ok(
    !row.paused && row.content_version === 2 && row.variants[0].stock === 6,
    "Resume restores shopping visibility without changing stock or reviewed content",
  );
  ok(
    (await anon(read)).rows[0].name === "Reviewed visibility gloves" &&
      (await anon(photos)).rows.length === 1,
    "Resumed product and its attached photo become public again",
  );
  await buyer(() => deliveryAction("accept", 2, {}, quotedId));
  ok(
    (
      await buyer(() =>
        db.query("select * from marketplace_delivery_requests where id=$1", [
          quotedId,
        ]),
      )
    ).rows[0].status === "accepted",
    "An unexpired original quote can be accepted after resuming",
  );
  const fresh = (
    await buyer(() =>
      deliveryCreate("88888888-8888-4888-8888-888888888885", items),
    )
  ).rows[0];
  ok(
    fresh.items[0].productName === "Reviewed visibility gloves",
    "New requests resume with the latest approved product content",
  );
  await denied(
    () => supplier(() => visibility(beforeResume.revision, true)),
    "replaying an old visibility revision after resuming",
  );
  const access = (
    await db.query(
      "select has_function_privilege('anon','set_listing_visibility(text,integer,boolean)','EXECUTE') as anon_execute,prosecdef,proconfig from pg_proc where oid='set_listing_visibility(text,integer,boolean)'::regprocedure",
    )
  ).rows[0];
  ok(
    !access.anon_execute &&
      !access.prosecdef &&
      access.proconfig.some((value) => value.startsWith("search_path=")),
    "Visibility RPC uses restricted execute grants and caller permissions with a pinned search path",
  );
}
