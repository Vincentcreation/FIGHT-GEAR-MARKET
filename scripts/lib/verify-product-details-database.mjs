import assert from "node:assert/strict";

export async function verifyProductDetailsDatabase({
  db,
  supplier,
  other,
  admin,
  anon,
  ok,
  denied,
}) {
  const variants = ["A0", "A1", "A2"].map((label) => ({
    id: label,
    label,
    sku: "GUIDE-" + label,
    priceUsd: 100,
    stock: 5,
  }));
  const details = {
    specifications: [{ label: "Material", value: "Supplier test fabric" }],
    careInstructions: "Read the care label.",
    fitNotes: "Supplier-specific training fit.",
    sizeGuide: {
      basis: "body",
      instructions: "Measure height and body weight.",
      columns: [
        { name: "Height", unit: "cm" },
        { name: "Weight", unit: "kg" },
      ],
      rows: [
        { label: "A0", values: ["155–164", "50–59"] },
        { label: "A1", values: ["165–174", "60–74"] },
        { label: "A2", values: ["175–184", "75–89"] },
      ],
    },
  };
  const id = "details-gear";
  const read = () =>
    db.query("select * from marketplace_listings where id=$1", [id]);
  const write = (value) =>
    db.query(
      "update marketplace_listings set details=$1::jsonb where id=$2 returning *",
      [JSON.stringify(value), id],
    );
  const result = await supplier(() =>
    db.query(
      "insert into marketplace_listings(id,slug,brand_id,name,category,variant_kind,variants) values($1,$1,'brand-nak-muay-forge','Guide test gi','gis','size',$2::jsonb) returning *",
      [id, JSON.stringify(variants)],
    ),
  );
  ok(
    JSON.stringify(result.rows[0].details) === "{}",
    "Existing and new drafts default to empty details",
  );
  const saved = (await supplier(() => write(details))).rows[0];
  ok(
    saved.revision === 2 && saved.details.sizeGuide.rows.length === 3,
    "Owner saves structured specifications and complete size guide",
  );
  ok(
    (await other(read)).rows.length === 0,
    "Other brands cannot read private product details",
  );
  ok(
    (await anon(read)).rows.length === 0,
    "Anonymous visitors cannot read draft measurements",
  );
  ok(
    (await other(() => write({ ...details, fitNotes: "Foreign change" }))).rows
      .length === 0,
    "Other brands cannot update product details",
  );

  const invalid = [
    null,
    [],
    { verified: true },
    { specifications: null },
    { fitNotes: null },
    { specifications: [{ label: "", value: "x" }] },
    {
      specifications: [
        { label: "Material", value: "x" },
        { label: " material ", value: "y" },
      ],
    },
    {
      specifications: Array.from({ length: 9 }, (_, i) => ({
        label: "Fact " + i,
        value: "x",
      })),
    },
    { specifications: [{ label: "a".repeat(61), value: "x" }] },
    { careInstructions: "x".repeat(2001) },
    { fitNotes: "x".repeat(1501) },
    { ...details, sizeGuide: { ...details.sizeGuide, basis: "universal" } },
    { ...details, sizeGuide: { ...details.sizeGuide, columns: [] } },
    {
      ...details,
      sizeGuide: {
        ...details.sizeGuide,
        columns: [{ name: "Height", unit: "auto" }],
      },
    },
    {
      ...details,
      sizeGuide: {
        ...details.sizeGuide,
        columns: [
          { name: "Height", unit: "cm" },
          { name: " height ", unit: "cm" },
        ],
      },
    },
    {
      ...details,
      sizeGuide: {
        ...details.sizeGuide,
        rows: details.sizeGuide.rows.slice(1),
      },
    },
    {
      ...details,
      sizeGuide: {
        ...details.sizeGuide,
        rows: [
          details.sizeGuide.rows[0],
          details.sizeGuide.rows[0],
          details.sizeGuide.rows[2],
        ],
      },
    },
    {
      ...details,
      sizeGuide: {
        ...details.sizeGuide,
        rows: [
          { label: "OTHER", values: ["1", "2"] },
          ...details.sizeGuide.rows.slice(1),
        ],
      },
    },
    {
      ...details,
      sizeGuide: {
        ...details.sizeGuide,
        rows: [
          { label: "A0", values: [""] },
          ...details.sizeGuide.rows.slice(1),
        ],
      },
    },
    {
      ...details,
      sizeGuide: { ...details.sizeGuide, instructions: "x".repeat(1001) },
    },
    { ...details, sizeGuide: { ...details.sizeGuide, verified: true } },
  ];
  for (const value of invalid)
    await denied(
      () => supplier(() => write(value)),
      "invalid product details from a direct API write",
    );
  assert.deepEqual((await supplier(read)).rows[0].details, details);
  ok(true, "Rejected metadata updates leave the stored chart unchanged");
  await denied(
    () =>
      supplier(() =>
        db.query(
          "update marketplace_listings set variants=$1::jsonb where id=$2",
          [
            JSON.stringify([
              { ...variants[0], label: "A3" },
              ...variants.slice(1),
            ]),
            id,
          ],
        ),
      ),
    "variant edits that leave a stale size guide",
  );
  await supplier(() =>
    db.query(
      "update marketplace_listings set status='pending_review' where id=$1",
      [id],
    ),
  );
  ok(
    (await supplier(() => write({ ...details, fitNotes: "Unreviewed edit" })))
      .rows.length === 0,
    "Pending review blocks supplier metadata updates through RLS",
  );
  await denied(
    () =>
      admin(() =>
        db.query(
          "update marketplace_listings set status='published',details='{}' where id=$1",
          [id],
        ),
      ),
    "admin changing product details inside a review decision",
  );
  let row = (await admin(read)).rows[0];
  await admin(() =>
    db.query(
      "select * from review_marketplace_listing($1,$2,'rejected','Confirm measurements')",
      [id, row.revision],
    ),
  );
  await supplier(() =>
    write({ ...details, fitNotes: "Corrected supplier fit note." }),
  );
  await supplier(() =>
    db.query(
      "update marketplace_listings set status='pending_review' where id=$1",
      [id],
    ),
  );
  row = (await admin(read)).rows[0];
  await admin(() =>
    db.query(
      "select * from review_marketplace_listing($1,$2,'published','Reviewed supplier measurements')",
      [id, row.revision],
    ),
  );
  const published = (await anon(read)).rows[0];
  ok(
    published.details.fitNotes === "Corrected supplier fit note." &&
      published.details.sizeGuide.basis === "body",
    "Reviewed details become public after correction and approval",
  );
  await denied(
    () => supplier(() => write({})),
    "replacing a published size guide",
  );
  await denied(
    () =>
      supplier(() =>
        write({ ...details, careInstructions: "New unreviewed care copy" }),
      ),
    "changing care after publication",
  );
  const stock = variants.map((variant) => ({ ...variant, stock: 6 }));
  await supplier(() =>
    db.query("update marketplace_listings set variants=$1::jsonb where id=$2", [
      JSON.stringify(stock),
      id,
    ]),
  );
  const afterStock = (await anon(read)).rows[0];
  ok(
    afterStock.variants[0].stock === 6 &&
      JSON.stringify(afterStock.details) === JSON.stringify(published.details),
    "Published stock changes preserve reviewed measurements",
  );
  const grants = await db.query(
    "select prosecdef from pg_proc where oid='private.valid_marketplace_details(jsonb,jsonb)'::regprocedure",
  );
  ok(
    grants.rows[0].prosecdef === false,
    "Details validator uses invoker permissions",
  );
  const access = await db.query(
    "select has_function_privilege('anon','private.valid_marketplace_details(jsonb,jsonb)','EXECUTE') as anon_execute, has_function_privilege('authenticated','private.valid_marketplace_details(jsonb,jsonb)','EXECUTE') as user_execute",
  );
  ok(
    !access.rows[0].anon_execute && access.rows[0].user_execute,
    "Validator grants stay limited to authenticated validation",
  );
}
