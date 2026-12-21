import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { verifySupportDatabase } from "./lib/verify-support-database.mjs";
import { verifyProductDetailsDatabase } from "./lib/verify-product-details-database.mjs";
import { verifyListingChangesDatabase } from "./lib/verify-listing-changes-database.mjs";
import { verifyListingVisibilityDatabase } from "./lib/verify-listing-visibility-database.mjs";

const db = new PGlite();
const users = {
  supplier: "00000000-0000-4000-8000-000000000001",
  other: "00000000-0000-4000-8000-000000000002",
  admin: "00000000-0000-4000-8000-000000000003",
  unassigned: "00000000-0000-4000-8000-000000000004",
  applicantB: "00000000-0000-4000-8000-000000000005",
  applicantC: "00000000-0000-4000-8000-000000000006",
};
const variants = JSON.stringify([
  { id: "12", label: "12 oz", sku: "TEST-12", priceUsd: 80, stock: 10 },
]);
let checks = 0;

async function as(role, id, operation) {
  assert(["anon", "authenticated"].includes(role));
  await db.exec("begin");
  try {
    await db.exec("set local role " + role);
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
      id ?? "",
    ]);
    const result = await operation();
    await db.exec("commit");
    return result;
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
}
const supplier = (operation) => as("authenticated", users.supplier, operation);
const other = (operation) => as("authenticated", users.other, operation);
const admin = (operation) => as("authenticated", users.admin, operation);
const anon = (operation) => as("anon", null, operation);
function ok(condition, name) {
  assert(condition, name);
  checks += 1;
}
async function denied(operation, name) {
  await assert.rejects(operation);
  checks += 1;
  console.log("Denied:", name);
}

try {
  // Auth identity and Storage tables are fixtures; actual policies, constraints and triggers run in PostgreSQL.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text references storage.buckets(id), name text, primary key (bucket_id, name));
    alter table storage.buckets enable row level security;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
  `);
  const migrations = new URL("../supabase/migrations/", import.meta.url);
  for (const name of (await readdir(migrations))
    .filter((file) => file.endsWith(".sql"))
    .sort())
    await db.exec(await readFile(new URL(name, migrations), "utf8"));
  for (const id of Object.values(users))
    await db.query("insert into auth.users values ($1)", [id]);
  await db.query(
    `insert into public.marketplace_accounts (user_id, role, name, brand_id) values
    ($1, 'supplier', 'Supplier A', 'brand-nak-muay-forge'),
    ($2, 'supplier', 'Supplier B', 'brand-siam-strike'),
    ($3, 'admin', 'Admin', null)`,
    [users.supplier, users.other, users.admin],
  );

  const insert = (id, brand, value = variants) =>
    db.query(
      `
    insert into public.marketplace_listings (id, slug, brand_id, name, category, variant_kind, variants)
    values ($1, $1, $2, 'Test gloves', 'gloves', 'weight', $3::jsonb) returning *`,
      [id, brand, value],
    );
  let result = await supplier(() =>
    insert("test-gloves", "brand-nak-muay-forge"),
  );
  ok(
    result.rows[0].revision === 1 && result.rows[0].status === "draft",
    "Supplier can create a draft",
  );
  ok(
    (await anon(() => db.query("select * from marketplace_listings"))).rows
      .length === 0,
    "Anonymous visitor cannot read draft",
  );
  ok(
    (await other(() => db.query("select * from marketplace_listings"))).rows
      .length === 0,
    "Other supplier cannot read draft",
  );
  ok(
    (
      await other(() =>
        db.query(
          "update marketplace_listings set name = 'stolen' where id = 'test-gloves' returning id",
        ),
      )
    ).rows.length === 0,
    "Other supplier cannot edit draft",
  );
  await denied(
    () => other(() => insert("foreign", "brand-nak-muay-forge")),
    "creating a listing for another brand",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          "update marketplace_listings set brand_id = 'brand-siam-strike' where id = 'test-gloves'",
        ),
      ),
    "reassigning brand ownership",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          "update marketplace_listings set status = 'published' where id = 'test-gloves'",
        ),
      ),
    "supplier self-publication",
  );
  await denied(
    () =>
      supplier(() => db.exec("update marketplace_accounts set role = 'admin'")),
    "self-granting admin",
  );
  await denied(
    () =>
      as("authenticated", users.unassigned, () =>
        insert("unassigned", "brand-siam-strike"),
      ),
    "unassigned account creating a product",
  );
  await denied(
    () => anon(() => db.query("select * from marketplace_accounts")),
    "anonymous account data access",
  );
  await denied(
    () =>
      supplier(() =>
        insert(
          "bad-variants",
          "brand-nak-muay-forge",
          '[{"id":"x","label":"x","sku":"x","stock":1}]',
        ),
      ),
    "missing price",
  );
  await denied(
    () =>
      supplier(() =>
        insert(
          "bad-stock",
          "brand-nak-muay-forge",
          variants.replace('"stock":10', '"stock":1.5'),
        ),
      ),
    "fractional stock",
  );

  result = await supplier(() =>
    db.query(
      "update marketplace_listings set status = 'pending_review' where id = 'test-gloves' and revision = 1 returning *",
    ),
  );
  ok(
    result.rows[0].revision === 2 && result.rows[0].submitted_at !== null,
    "Submission records its revision and time",
  );
  ok(
    (
      await supplier(() =>
        db.query(
          "update marketplace_listings set name = 'changed during review' returning id",
        ),
      )
    ).rows.length === 0,
    "Pending listing is locked for supplier",
  );
  await denied(
    () =>
      other(() =>
        db.query(
          "select * from review_marketplace_listing('test-gloves', 2, 'published', '')",
        ),
      ),
    "supplier approving a product",
  );
  result = await admin(() =>
    db.query(
      "select * from review_marketplace_listing('test-gloves', 2, 'rejected', 'Revise details')",
    ),
  );
  ok(
    result.rows[0].status === "rejected" && result.rows[0].revision === 3,
    "Admin rejection is recorded",
  );
  ok(
    (
      await supplier(() =>
        db.query("select note from marketplace_review_notes"),
      )
    ).rows[0].note === "Revise details",
    "Supplier can read own review",
  );
  ok(
    (await other(() => db.query("select note from marketplace_review_notes")))
      .rows.length === 0,
    "Other supplier cannot read private review",
  );

  result = await supplier(() =>
    db.query(
      "update marketplace_listings set name = 'Revised gloves' where id = 'test-gloves' and revision = 3 returning *",
    ),
  );
  ok(result.rows[0].revision === 4, "Rejected draft can be corrected");
  ok(
    (
      await supplier(() =>
        db.query(
          "update marketplace_listings set name = 'stale edit' where id = 'test-gloves' and revision = 3 returning id",
        ),
      )
    ).rows.length === 0,
    "Stale update does not overwrite a newer revision",
  );
  await supplier(() =>
    db.query(
      "update marketplace_listings set status = 'pending_review' where id = 'test-gloves' and revision = 4",
    ),
  );
  await denied(
    () =>
      admin(() =>
        db.query(
          "select * from review_marketplace_listing('test-gloves', 5, 'published', $1)",
          ["x".repeat(2001)],
        ),
      ),
    "invalid review note",
  );
  result = await admin(() =>
    db.query(
      "select status, revision from marketplace_listings where id = 'test-gloves'",
    ),
  );
  ok(
    result.rows[0].status === "pending_review" && result.rows[0].revision === 5,
    "Failed review rolls back publication and revision together",
  );
  await admin(() =>
    db.query(
      "select * from review_marketplace_listing('test-gloves', 5, 'published', 'Approved')",
    ),
  );
  result = await anon(() => db.query("select * from marketplace_listings"));
  ok(
    result.rows.length === 1 && result.rows[0].name === "Revised gloves",
    "Independent anonymous reader sees the approved product",
  );
  ok(
    !("note" in result.rows[0]),
    "Published product excludes private review comments",
  );
  await denied(
    () => anon(() => db.query("select * from marketplace_review_notes")),
    "anonymous review comment access",
  );
  ok(
    (await other(() => db.query("select * from marketplace_review_notes"))).rows
      .length === 0,
    "Published review remains private to its brand",
  );
  await denied(
    () =>
      supplier(() =>
        db.query(
          "update marketplace_listings set name = 'edit after approval' where id = 'test-gloves'",
        ),
      ),
    "editing published content",
  );
  await denied(
    () =>
      admin(() =>
        db.query(
          "select * from review_marketplace_listing('test-gloves', 5, 'published', '')",
        ),
      ),
    "replaying a review",
  );

  await denied(
    () =>
      supplier(() =>
        insert(
          "array-variant",
          "brand-nak-muay-forge",
          '[ ["id", "label", "sku", "priceUsd", "stock"] ]',
        ),
      ),
    "array masquerading as variant object",
  );

  // Published inventory changes cannot bypass review for other product fields.
  result = await supplier(() =>
    db.query(
      "update marketplace_listings set variants = jsonb_set(variants, '{0,stock}', '0') where id = 'test-gloves' and revision = 6 returning *",
    ),
  );
  ok(
    result.rows[0].revision === 7 && result.rows[0].variants[0].stock === 0,
    "Supplier can mark a published variant out of stock",
  );
  ok(
    (
      await anon(() =>
        db.query(
          "select variants from marketplace_listings where id = 'test-gloves'",
        ),
      )
    ).rows[0].variants[0].stock === 0,
    "Public stock reflects the supplier update",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          "update marketplace_listings set variants = jsonb_set(variants, '{0,priceUsd}', '1') where id = 'test-gloves'",
        ),
      ),
    "changing a published price",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          "update marketplace_listings set variants = jsonb_set(variants, '{0,sku}', '\"new-sku\"') where id = 'test-gloves'",
        ),
      ),
    "changing a published SKU",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          "update marketplace_listings set variants = variants || variants where id = 'test-gloves'",
        ),
      ),
    "adding variants after publication",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          "update marketplace_listings set variants = jsonb_set(variants, '{0,stock}', '-1') where id = 'test-gloves'",
        ),
      ),
    "negative stock",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          "update marketplace_listings set variants = jsonb_set(variants, '{0,stock}', '0.5') where id = 'test-gloves'",
        ),
      ),
    "fractional published stock",
  );
  ok(
    (
      await supplier(() =>
        db.query(
          "update marketplace_listings set variants = jsonb_set(variants, '{0,stock}', '2') where id = 'test-gloves' and revision = 6 returning id",
        ),
      )
    ).rows.length === 0,
    "Stale stock edit cannot overwrite current stock",
  );
  ok(
    (
      await other(() =>
        db.query(
          "update marketplace_listings set variants = jsonb_set(variants, '{0,stock}', '2') where id = 'test-gloves' returning id",
        ),
      )
    ).rows.length === 0,
    "Other supplier cannot change published stock",
  );

  // The private bucket exposes only photos referenced by published listings.
  await supplier(() => insert("media-gloves", "brand-nak-muay-forge"));
  const path =
    "brand-nak-muay-forge/media-gloves/00000000-0000-4000-8000-000000000001.webp";
  const extraPath = path.replace("000000000001.webp", "000000000002.webp");
  const photo = { path, alt: "Test gloves" };
  const upload = (name, bucket = "fgm-product-photos") =>
    db.query(
      "insert into storage.objects (bucket_id, name) values ($1, $2) returning name",
      [bucket, name],
    );
  const readPhotos = () => db.query("select name from storage.objects");
  const removePhoto = (name) =>
    db.query("delete from storage.objects where name = $1 returning name", [
      name,
    ]);
  await supplier(() => upload(path));
  await supplier(() => upload(extraPath));
  ok(
    (await supplier(readPhotos)).rows.length === 2,
    "Supplier can read their draft photos",
  );
  ok(
    (await admin(readPhotos)).rows.length === 2,
    "Admin can inspect draft photos",
  );
  ok(
    (await anon(readPhotos)).rows.length === 0,
    "Draft photos are hidden from anonymous visitors",
  );
  ok(
    (await other(readPhotos)).rows.length === 0,
    "Draft photos are hidden from other brands",
  );
  await denied(() => anon(() => upload(path)), "anonymous upload");
  await denied(
    () => other(() => upload(path)),
    "uploading to another brand's folder",
  );
  await denied(
    () => supplier(() => upload(path.replace(".webp", ".svg"))),
    "non-WebP object path",
  );
  await denied(
    () => supplier(() => upload(path + "/extra")),
    "nested object path",
  );
  const setImages = (images) =>
    db.query(
      "update marketplace_listings set images = $1::jsonb where id = 'media-gloves' returning *",
      [JSON.stringify(images)],
    );
  await denied(
    () =>
      supplier(() =>
        setImages([
          {
            ...photo,
            path: path.replace("brand-nak-muay-forge", "brand-siam-strike"),
          },
        ]),
      ),
    "cross-brand photo reference",
  );
  await denied(
    () =>
      supplier(() =>
        setImages([{ ...photo, path: "https://external.test/photo.webp" }]),
      ),
    "external photo URL in listing",
  );
  await denied(
    () => supplier(() => setImages([photo, photo])),
    "duplicate photo reference",
  );
  await denied(
    () =>
      supplier(() =>
        setImages(
          Array.from({ length: 7 }, (_, index) => ({
            ...photo,
            path: path.replace("000000000001.webp", `00000000000${index}.webp`),
          })),
        ),
      ),
    "more than six photos",
  );
  await denied(
    () => supplier(() => setImages([["path", "alt"]])),
    "array masquerading as photo object",
  );
  await supplier(() => setImages([photo]));
  ok(
    (await supplier(() => removePhoto(path))).rows.length === 0,
    "Attached draft photo cannot be deleted",
  );
  await supplier(() => setImages([]));
  ok(
    (await supplier(() => removePhoto(path))).rows.length === 1,
    "Detached draft photo can be cleaned up",
  );
  await supplier(() => upload(path));
  await supplier(() => setImages([photo]));
  const submitted = await supplier(() =>
    db.query(
      "update marketplace_listings set status = 'pending_review' where id = 'media-gloves' returning revision",
    ),
  );
  await denied(
    () =>
      supplier(() =>
        upload(path.replace("000000000001.webp", "000000000003.webp")),
      ),
    "upload during review",
  );
  await admin(() =>
    db.query(
      "select * from review_marketplace_listing('media-gloves', $1, 'published', '')",
      [submitted.rows[0].revision],
    ),
  );
  ok(
    (await anon(readPhotos)).rows.length === 1,
    "Only the attached published photo is public",
  );
  ok(
    (await other(readPhotos)).rows.length === 1,
    "Other brand can see the published photo only",
  );
  ok(
    (await as("authenticated", users.unassigned, readPhotos)).rows.length === 1,
    "Unassigned account sees only published photos",
  );
  ok(
    (await supplier(() => removePhoto(path))).rows.length === 0,
    "Published photo cannot be deleted",
  );
  ok(
    (await other(() => removePhoto(path))).rows.length === 0,
    "Other brand cannot delete a published photo",
  );
  ok(
    (await supplier(() => removePhoto(extraPath))).rows.length === 1,
    "Unreferenced private upload can be cleaned up",
  );
  await denied(
    () =>
      supplier(() =>
        db.exec(
          "update marketplace_listings set images = '[]' where id = 'media-gloves'",
        ),
      ),
    "changing photos after publication",
  );
  ok(
    (
      await supplier(() =>
        db.query(
          "update storage.objects set name = 'overwritten' returning name",
        ),
      )
    ).rows.length === 0,
    "Object overwrites are not granted by any marketplace policy",
  );
  const bucket = (
    await db.query(
      "select * from storage.buckets where id = 'fgm-product-photos'",
    )
  ).rows[0];
  ok(
    bucket.public === false &&
      Number(bucket.file_size_limit) === 2097152 &&
      bucket.allowed_mime_types[0] === "image/webp",
    "Bucket requires private WebP photos up to 2 MB",
  );

  // Applications remain private; one reviewed decision provisions brand + access atomically.
  const candidate = (operation) =>
    as("authenticated", users.unassigned, operation);
  const candidateB = (operation) =>
    as("authenticated", users.applicantB, operation);
  const candidateC = (operation) =>
    as("authenticated", users.applicantC, operation);
  const applicationId = "10000000-0000-4000-8000-000000000001";
  const applicationB = "10000000-0000-4000-8000-000000000002";
  const applicationC = "10000000-0000-4000-8000-000000000003";
  const apply = (id, userId, name = "New Grappling Gear") =>
    db.query(
      `
    insert into marketplace_supplier_applications
      (id, user_id, brand_name, tagline, origin, description, website, contact_name, contact_email, authorized)
      values ($1, $2, $3, 'Built for every round', 'Bangkok, Thailand', 'Equipment for striking and grappling.',
        'https://example.test/', 'Supplier contact', 'private@example.test', true) returning *`,
      [id, userId, name],
    );
  const decide = (id, revision, decision, note = "") =>
    db.query(
      "select * from public.review_supplier_application($1, $2, $3, $4)",
      [id, revision, decision, note],
    );
  result = await candidate(() => apply(applicationId, users.unassigned));
  ok(
    result.rows[0].status === "pending" && result.rows[0].revision === 1,
    "Applicant can submit a pending application",
  );
  await denied(
    () => candidate(() => apply(applicationB, users.unassigned)),
    "duplicate application for one account",
  );
  await denied(
    () => candidateB(() => apply(applicationB, users.unassigned)),
    "impersonating another applicant",
  );
  await denied(
    () => supplier(() => apply(applicationB, users.supplier)),
    "existing supplier applying for another brand",
  );
  await denied(
    () =>
      anon(() => db.query("select * from marketplace_supplier_applications")),
    "public application contact data access",
  );
  ok(
    (
      await candidate(() =>
        db.query("select * from marketplace_supplier_applications"),
      )
    ).rows.length === 1,
    "Applicant can read their own application",
  );
  ok(
    (
      await candidateB(() =>
        db.query("select * from marketplace_supplier_applications"),
      )
    ).rows.length === 0,
    "Another applicant cannot read the application",
  );
  ok(
    (
      await supplier(() =>
        db.query("select * from marketplace_supplier_applications"),
      )
    ).rows.length === 0,
    "Supplier cannot read candidate contact data",
  );
  ok(
    (
      await admin(() =>
        db.query("select * from marketplace_supplier_applications"),
      )
    ).rows.length === 1,
    "Admin can review private application details",
  );
  ok(
    (
      await candidate(() =>
        db.query(
          "update marketplace_supplier_applications set brand_name = 'changed while pending' returning id",
        ),
      )
    ).rows.length === 0,
    "Pending application is locked",
  );
  ok(
    (
      await candidate(() =>
        db.query(
          "update marketplace_supplier_applications set status = 'approved', brand_id = 'brand-nak-muay-forge' returning id",
        ),
      )
    ).rows.length === 0,
    "Applicant cannot self-approve",
  );
  ok(
    (
      await admin(() =>
        db.query(
          "update marketplace_supplier_applications set status = 'approved', brand_id = 'brand-nak-muay-forge' returning id",
        ),
      )
    ).rows.length === 0,
    "Direct admin PATCH cannot bypass provisioning RPC",
  );
  await denied(
    () => candidate(() => decide(applicationId, 1, "approved")),
    "applicant calling privileged approval",
  );
  await denied(
    () => supplier(() => decide(applicationId, 1, "approved")),
    "supplier calling privileged approval",
  );
  await denied(
    () => anon(() => decide(applicationId, 1, "approved")),
    "anonymous calling approval RPC",
  );
  await denied(
    () => admin(() => decide(applicationId, 1, "rejected")),
    "rejecting without actionable feedback",
  );
  await denied(
    () => admin(() => decide(applicationId, 1, "admin")),
    "invalid application decision",
  );
  result = await admin(() =>
    decide(
      applicationId,
      1,
      "rejected",
      "Please describe your range of equipment.",
    ),
  );
  ok(
    result.rows[0].revision === 2 &&
      result.rows[0].review_note.includes("equipment"),
    "Rejection records feedback and revision",
  );
  await denied(
    () =>
      candidate(() =>
        db.query(
          "update marketplace_supplier_applications set status='pending', user_id=$1 where id=$2",
          [users.applicantB, applicationId],
        ),
      ),
    "reassigning application ownership",
  );
  await denied(
    () =>
      candidate(() =>
        db.query(
          "update marketplace_supplier_applications set status='pending', website='javascript:alert(1)' where id=$1",
          [applicationId],
        ),
      ),
    "unsafe brand website protocol",
  );
  await denied(
    () =>
      candidate(() =>
        db.query(
          "update marketplace_supplier_applications set status='pending', authorized=false where id=$1",
          [applicationId],
        ),
      ),
    "missing representation confirmation",
  );
  result = await candidate(() =>
    db.query(
      "update marketplace_supplier_applications set status='pending', description='Gloves, shorts and grappling apparel.', review_note='forged' where id=$1 and revision=2 returning *",
      [applicationId],
    ),
  );
  ok(
    result.rows[0].revision === 3 && result.rows[0].review_note === "",
    "Applicant can revise and resubmit; stale feedback is cleared",
  );
  ok(
    (
      await candidate(() =>
        db.query(
          "update marketplace_supplier_applications set status='pending' where id=$1 and revision=2 returning id",
          [applicationId],
        ),
      )
    ).rows.length === 0,
    "Stale resubmission cannot overwrite a newer application",
  );
  await denied(
    () => admin(() => decide(applicationId, 2, "approved")),
    "stale application review",
  );
  result = await admin(() => decide(applicationId, 3, "approved", "Approved"));
  const approved = result.rows[0];
  ok(
    approved.status === "approved" &&
      approved.revision === 4 &&
      approved.brand_id === "brand-" + applicationId,
    "Approval assigns its deterministic brand",
  );
  const newAccount = (
    await candidate(() => db.query("select * from marketplace_accounts"))
  ).rows[0];
  ok(
    newAccount.role === "supplier" && newAccount.brand_id === approved.brand_id,
    "Approved applicant receives supplier access",
  );
  const publicBrand = (
    await anon(() =>
      db.query("select * from marketplace_brands where id=$1", [
        approved.brand_id,
      ]),
    )
  ).rows[0];
  ok(
    publicBrand.name === "New Grappling Gear" &&
      publicBrand.description.includes("grappling"),
    "Approved brand profile is public",
  );
  ok(
    !("contact_email" in publicBrand) && !("review_note" in publicBrand),
    "Public brand excludes private application data",
  );
  ok(
    (
      await candidate(() =>
        db.query(
          "update marketplace_supplier_applications set status='pending' returning id",
        ),
      )
    ).rows.length === 0,
    "Approved application cannot be reopened by its supplier",
  );
  await denied(
    () => admin(() => decide(applicationId, 3, "approved")),
    "replaying supplier approval",
  );
  result = await candidate(() =>
    insert("new-brand-product", approved.brand_id),
  );
  ok(
    result.rows[0].brand_id === approved.brand_id,
    "Provisioned supplier can create products for the new brand",
  );
  await denied(
    () => other(() => insert("new-brand-stolen", approved.brand_id)),
    "foreign supplier creating products for the new brand",
  );

  // Duplicate brand names fail without partially creating an account or changing status.
  await candidateB(() =>
    apply(applicationB, users.applicantB, "NEW GRAPPLING GEAR"),
  );
  await denied(
    () => admin(() => decide(applicationB, 1, "approved")),
    "duplicate brand name ignoring case",
  );
  ok(
    (
      await candidateB(() =>
        db.query(
          "select status, revision from marketplace_supplier_applications",
        ),
      )
    ).rows[0].status === "pending",
    "Failed approval keeps application pending",
  );
  ok(
    (await candidateB(() => db.query("select * from marketplace_accounts")))
      .rows.length === 0,
    "Failed approval grants no supplier access",
  );

  // Force a failure after brand insertion to exercise full transactional rollback.
  await candidateC(() =>
    apply(applicationC, users.applicantC, "Rollback Gear"),
  );
  await db.exec(`create function public.test_deny_supplier_provision() returns trigger language plpgsql as $$
    begin if new.user_id = '${users.applicantC}'::uuid then raise exception 'Test provisioning failure'; end if; return new; end; $$;
    create trigger test_deny_supplier_provision before insert on marketplace_accounts for each row execute function public.test_deny_supplier_provision();`);
  await denied(
    () => admin(() => decide(applicationC, 1, "approved")),
    "provisioning failure after brand insert",
  );
  ok(
    (
      await anon(() =>
        db.query("select * from marketplace_brands where id=$1", [
          "brand-" + applicationC,
        ]),
      )
    ).rows.length === 0,
    "Failed provisioning rolls back the brand profile",
  );
  ok(
    (await candidateC(() => db.query("select * from marketplace_accounts")))
      .rows.length === 0,
    "Failed provisioning leaves no account",
  );
  const rolledBack = (
    await candidateC(() =>
      db.query("select * from marketplace_supplier_applications"),
    )
  ).rows[0];
  ok(
    rolledBack.status === "pending" && rolledBack.revision === 1,
    "Failed provisioning rolls back application status and revision",
  );
  await db.exec(
    "drop trigger test_deny_supplier_provision on marketplace_accounts; drop function public.test_deny_supplier_provision()",
  );
  await admin(() => decide(applicationC, 1, "approved"));
  ok(
    (await candidateC(() => db.query("select * from marketplace_accounts")))
      .rows[0].role === "supplier",
    "Approval succeeds after the provisioning issue is resolved",
  );
  const reviewFunctions =
    await db.query(`select n.nspname, p.prosecdef, p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where p.proname='review_supplier_application' order by n.nspname`);
  ok(
    reviewFunctions.rows.length === 2 &&
      reviewFunctions.rows[0].nspname === "private" &&
      reviewFunctions.rows[0].prosecdef === true &&
      reviewFunctions.rows[1].prosecdef === false,
    "Privileged provisioning stays private; exposed wrapper uses caller permissions",
  );
  ok(
    reviewFunctions.rows.every((row) =>
      row.proconfig.some((setting) => setting.startsWith("search_path=")),
    ),
    "Provisioning functions pin their search path",
  );
  const applicationGrants = (
    await db.query(`select
    has_table_privilege('authenticated','marketplace_brands','INSERT') as brand_write,
    has_table_privilege('authenticated','marketplace_accounts','INSERT') as account_write,
    has_function_privilege('anon','public.review_supplier_application(uuid,integer,text,text)','EXECUTE') as anonymous_review`)
  ).rows[0];
  ok(
    Object.values(applicationGrants).every((allowed) => allowed === false),
    "Raw brand/account provisioning and anonymous reviews remain revoked",
  );

  const sizedVariants = JSON.stringify([
    { id: "a2", label: "A2", sku: "GEAR-A2", priceUsd: 98, stock: 4 },
  ]);
  for (const category of ["gis", "rashguards", "shin-guards"]) {
    const created = await supplier(() =>
      db.query(
        `insert into marketplace_listings
      (id, slug, brand_id, name, category, variant_kind, variants)
      values ($1, $1, 'brand-nak-muay-forge', 'New category gear', $2, 'size', $3::jsonb) returning *`,
        ["category-" + category, category, sizedVariants],
      ),
    );
    ok(
      created.rows[0].category === category &&
        created.rows[0].variant_kind === "size",
      "Supplier can create a sized listing for " + category,
    );
    await denied(
      () =>
        supplier(() =>
          db.query(
            "update marketplace_listings set variant_kind='weight' where id=$1",
            ["category-" + category],
          ),
        ),
      "wrong variant kind for " + category,
    );
  }
  await denied(
    () =>
      supplier(() =>
        db.query(
          "update marketplace_listings set category='unsupported' where id='category-gis'",
        ),
      ),
    "unsupported gear category",
  );

  // A CSV import uses one multi-row INSERT under the existing supplier role.
  const bulkInsert = (rows) =>
    db.query(
      `insert into marketplace_listings
    (id, slug, brand_id, name, category, variant_kind, variants)
    select id, id, brand_id, 'Imported gear', 'gloves', 'weight', variants
    from jsonb_to_recordset($1::jsonb) as item(id text, brand_id text, variants jsonb)
    returning id, status`,
      [JSON.stringify(rows)],
    );
  const bulkRow = (
    id,
    brand = "brand-nak-muay-forge",
    value = JSON.parse(variants),
  ) => ({ id, brand_id: brand, variants: value });
  const bulk = await supplier(() =>
    bulkInsert([bulkRow("bulk-one"), bulkRow("bulk-two")]),
  );
  ok(
    bulk.rows.length === 2 && bulk.rows.every((row) => row.status === "draft"),
    "Batch import creates only own-brand drafts",
  );
  ok(
    (
      await anon(() =>
        db.query("select id from marketplace_listings where id like 'bulk-%'"),
      )
    ).rows.length === 0,
    "Imported drafts remain private to anonymous shoppers",
  );
  ok(
    (
      await other(() =>
        db.query("select id from marketplace_listings where id like 'bulk-%'"),
      )
    ).rows.length === 0,
    "Imported drafts remain private to other suppliers",
  );
  await denied(
    () =>
      supplier(() =>
        bulkInsert([
          bulkRow("bulk-own-rollback"),
          bulkRow("bulk-foreign", "brand-siam-strike"),
        ]),
      ),
    "batch containing another brand",
  );
  ok(
    (
      await supplier(() =>
        db.query(
          "select id from marketplace_listings where id='bulk-own-rollback'",
        ),
      )
    ).rows.length === 0,
    "A foreign-brand row rolls back the complete batch",
  );
  const invalidBatchVariants = [
    { id: "invalid", label: "12 oz", sku: "INVALID", priceUsd: 0, stock: 1 },
  ];
  await denied(
    () =>
      supplier(() =>
        bulkInsert([
          bulkRow("bulk-valid-rollback"),
          bulkRow("bulk-invalid", "brand-nak-muay-forge", invalidBatchVariants),
        ]),
      ),
    "batch containing an invalid price",
  );
  ok(
    (
      await supplier(() =>
        db.query(
          "select id from marketplace_listings where id='bulk-valid-rollback'",
        ),
      )
    ).rows.length === 0,
    "An invalid variant rolls back the complete batch",
  );
  await denied(
    () =>
      supplier(() =>
        bulkInsert([bulkRow("bulk-retry-rollback"), bulkRow("bulk-one")]),
      ),
    "batch replay of an existing import identity",
  );
  ok(
    (
      await supplier(() =>
        db.query(
          "select id from marketplace_listings where id='bulk-retry-rollback'",
        ),
      )
    ).rows.length === 0,
    "Repeated import identity saves no partial retry",
  );

  // Delivery requests use real PostgreSQL RLS, column grants and an INVOKER
  // command trigger. Buyers need Auth only, never a supplier marketplace role.
  const buyerId = "00000000-0000-4000-8000-000000000007";
  const strangerId = "00000000-0000-4000-8000-000000000008";
  await db.query("insert into auth.users values ($1),($2)", [
    buyerId,
    strangerId,
  ]);
  const buyer = (op) => as("authenticated", buyerId, op);
  const stranger = (op) => as("authenticated", strangerId, op);
  await supplier(() => insert("delivery-gloves", "brand-nak-muay-forge"));
  await supplier(() =>
    db.exec(
      "update marketplace_listings set status='pending_review' where id='delivery-gloves'",
    ),
  );
  await admin(() =>
    db.query(
      "select * from review_marketplace_listing('delivery-gloves',2,'published','Approved')",
    ),
  );
  const deliveryId = "11111111-1111-4111-8111-111111111111";
  const deliveryItems = [
    {
      productId: "delivery-gloves",
      variantId: "12",
      quantity: 2,
      unitPriceUsd: 0.01,
    },
  ];
  const deliveryCreate = (
    id = deliveryId,
    items = deliveryItems,
    brand = "brand-nak-muay-forge",
    rate = 0.05,
  ) =>
    db.query(
      "select * from create_delivery_request($1,$2,'Alex Demo','Canada','Toronto','M5V',$3::jsonb,$4)",
      [id, brand, JSON.stringify(items), rate],
    );
  const deliveryAction = (action, revision, data = {}, id = deliveryId) =>
    db.query("select * from advance_delivery_request($1,$2,$3,$4::jsonb)", [
      id,
      revision,
      action,
      JSON.stringify(data),
    ]);
  const deliveryRead = () =>
    db.query("select * from marketplace_delivery_requests");
  const quote = {
    shippingUsd: 24.5,
    carrier: "Demo Express",
    etaMinDays: 5,
    etaMaxDays: 10,
    validDays: 7,
    dutiesNote: "Demo import charges excluded.",
    note: "Sample only.",
  };
  result = await buyer(() => deliveryCreate());
  ok(
    result.rows[0].buyer_id === buyerId &&
      result.rows[0].status === "requested" &&
      result.rows[0].revision === 1,
    "Auth-only buyer can request a quote without a marketplace role",
  );
  ok(
    Number(result.rows[0].items_subtotal_usd) === 160 &&
      result.rows[0].items[0].unitPriceUsd === 80,
    "Request prices come from published variants, ignoring forged client prices",
  );
  ok(
    result.rows[0].simulation &&
      result.rows[0].history.length === 1 &&
      result.rows[0].input_items.length === 0,
    "Request is simulation-only with a canonical snapshot and initial history",
  );
  await denied(() => anon(deliveryRead), "anonymous delivery reads");
  await denied(
    () => anon(() => deliveryCreate()),
    "anonymous request creation",
  );
  ok(
    (await stranger(deliveryRead)).rows.length === 0,
    "Unrelated buyer cannot read a delivery request",
  );
  ok(
    (await other(deliveryRead)).rows.length === 0,
    "Other supplier cannot read a delivery request",
  );
  ok(
    (await supplier(deliveryRead)).rows.length === 1 &&
      (await admin(deliveryRead)).rows.length === 1,
    "Brand supplier and admin can read the request",
  );
  await denied(() => buyer(() => deliveryCreate()), "request identity replay");
  for (const column of [
    "buyer_id",
    "brand_id",
    "status",
    "items",
    "items_subtotal_usd",
    "simulation",
    "history",
    "revision",
    "expires_at",
  ])
    await denied(
      () =>
        buyer(() =>
          db.query(
            `update marketplace_delivery_requests set ${column}=${column} where id=$1`,
            [deliveryId],
          ),
        ),
      "raw delivery update: " + column,
    );
  await denied(
    () =>
      buyer(() =>
        db.query(
          "insert into marketplace_delivery_requests (id,buyer_id,brand_id,buyer_name,country,city,input_items,commission_rate) values ($1,$2,'brand-nak-muay-forge','Fake','Canada','Toronto',$3::jsonb,0.05)",
          [
            "22222222-2222-4222-8222-222222222222",
            strangerId,
            JSON.stringify(deliveryItems),
          ],
        ),
      ),
    "forged buyer ownership",
  );
  await denied(
    () => buyer(() => deliveryAction("quote", 1, quote)),
    "buyer quoting their own request",
  );
  await denied(
    () => other(() => deliveryAction("quote", 1, quote)),
    "foreign supplier quoting",
  );
  await denied(
    () => admin(() => deliveryAction("quote", 1, quote)),
    "admin changing a participant request",
  );
  await denied(
    () => buyer(() => deliveryAction("accept", 1)),
    "accepting before a quote exists",
  );
  for (const data of [
    { ...quote, shippingUsd: -1 },
    { ...quote, shippingUsd: 1.001 },
    { ...quote, etaMinDays: 11 },
    { ...quote, etaMaxDays: 121 },
    { ...quote, validDays: 31 },
    { ...quote, dutiesNote: "" },
  ])
    await denied(
      () => supplier(() => deliveryAction("quote", 1, data)),
      "invalid delivery quote",
    );
  result = await supplier(() => deliveryAction("quote", 1, quote));
  ok(
    result.rows[0].status === "quoted" &&
      Number(result.rows[0].shipping_usd) === 24.5 &&
      result.rows[0].revision === 2,
    "Supplier publishes a validated quote",
  );
  await denied(
    () => buyer(() => deliveryAction("accept", 1)),
    "accepting a stale quote revision",
  );
  // Expiry is a fixture mutation by the test owner, never an application API.
  await db.exec(
    "alter table marketplace_delivery_requests disable trigger guard_delivery_request",
  );
  await db.query(
    "update marketplace_delivery_requests set expires_at=now()-interval '1 day' where id=$1",
    [deliveryId],
  );
  await db.exec(
    "alter table marketplace_delivery_requests enable trigger guard_delivery_request",
  );
  await denied(
    () => buyer(() => deliveryAction("accept", 2)),
    "expired quote acceptance",
  );
  result = await supplier(() =>
    deliveryAction("quote", 2, { ...quote, shippingUsd: 25 }),
  );
  ok(
    result.rows[0].revision === 3 && Number(result.rows[0].shipping_usd) === 25,
    "Supplier can refresh an expired quote",
  );
  const lowStock = JSON.stringify([
    { id: "12", label: "12 oz", sku: "TEST-12", priceUsd: 80, stock: 1 },
  ]);
  await supplier(() =>
    db.query(
      "update marketplace_listings set variants=$1::jsonb where id='delivery-gloves'",
      [lowStock],
    ),
  );
  await denied(
    () => buyer(() => deliveryAction("accept", 3)),
    "stock no longer sufficient at acceptance",
  );
  await supplier(() =>
    db.query(
      "update marketplace_listings set variants=$1::jsonb where id='delivery-gloves'",
      [variants],
    ),
  );
  result = await buyer(() => deliveryAction("accept", 3));
  ok(
    result.rows[0].status === "accepted" && result.rows[0].revision === 4,
    "Buyer confirms an available non-expired quote",
  );
  ok(
    (
      await supplier(() =>
        db.query(
          "select variants from marketplace_listings where id='delivery-gloves'",
        ),
      )
    ).rows[0].variants[0].stock === 10,
    "Demo acceptance neither reserves nor deducts stock",
  );
  await denied(
    () => buyer(() => deliveryAction("cancel", 4)),
    "cancellation after acceptance",
  );
  await denied(
    () => supplier(() => deliveryAction("quote", 4, quote)),
    "requote after acceptance",
  );
  await denied(
    () =>
      buyer(() =>
        deliveryAction("ship", 4, { carrier: "Demo", trackingNumber: "DEMO" }),
      ),
    "buyer recording shipment",
  );
  await denied(
    () =>
      supplier(() =>
        deliveryAction("ship", 4, { carrier: "Demo", trackingNumber: "" }),
      ),
    "missing tracking reference",
  );
  result = await supplier(() =>
    deliveryAction("ship", 4, {
      carrier: "Demo Express",
      trackingNumber: "FGM-DEMO-001",
    }),
  );
  ok(
    result.rows[0].status === "shipped" &&
      result.rows[0].tracking_number === "FGM-DEMO-001",
    "Supplier records a demo carrier and tracking reference",
  );
  await denied(
    () => supplier(() => deliveryAction("receive", 5)),
    "supplier marking delivery received",
  );
  result = await buyer(() => deliveryAction("receive", 5));
  ok(
    result.rows[0].status === "delivered" &&
      result.rows[0].revision === 6 &&
      result.rows[0].history.length === 6,
    "Buyer receipt completes immutable status history",
  );
  await denied(
    () => buyer(() => deliveryAction("receive", 6)),
    "reopening a terminal delivery",
  );
  const closedId = "33333333-3333-4333-8333-333333333333";
  await buyer(() => deliveryCreate(closedId));
  await denied(
    () => supplier(() => deliveryAction("decline", 1, { note: "" }, closedId)),
    "empty supplier decline reason",
  );
  result = await supplier(() =>
    deliveryAction("decline", 1, { note: "Demo route unavailable." }, closedId),
  );
  ok(
    result.rows[0].status === "declined",
    "Supplier can decline with a reason",
  );
  await denied(
    () => buyer(() => deliveryAction("accept", 2, {}, closedId)),
    "accepting a declined request",
  );
  const cancelId = "44444444-4444-4444-8444-444444444444";
  await buyer(() => deliveryCreate(cancelId));
  result = await buyer(() => deliveryAction("cancel", 1, {}, cancelId));
  ok(result.rows[0].status === "cancelled", "Buyer can close an open request");
  await denied(
    () => supplier(() => deliveryAction("quote", 2, quote, cancelId)),
    "quoting a cancelled request",
  );
  for (const items of [
    [],
    [deliveryItems[0], deliveryItems[0]],
    [{ ...deliveryItems[0], quantity: 1.5 }],
    [{ ...deliveryItems[0], quantity: 100 }],
    [{ ...deliveryItems[0], productId: "bulk-one" }],
  ])
    await denied(
      () =>
        buyer(() =>
          deliveryCreate("55555555-5555-4555-8555-555555555555", items),
        ),
      "invalid, duplicate, excessive or private request items",
    );
  await denied(
    () =>
      buyer(() =>
        deliveryCreate(
          "55555555-5555-4555-8555-555555555555",
          deliveryItems,
          "brand-siam-strike",
        ),
      ),
    "cross-brand request items",
  );
  await denied(
    () =>
      buyer(() =>
        deliveryCreate(
          "55555555-5555-4555-8555-555555555555",
          deliveryItems,
          "brand-nak-muay-forge",
          0.5,
        ),
      ),
    "unsupported demo commission",
  );
  const deliveryFunctions = await db.query(
    "select prosecdef,proconfig from pg_proc where proname in ('delivery_items','guard_delivery_request','create_delivery_request','advance_delivery_request')",
  );
  ok(
    deliveryFunctions.rows.length === 4 &&
      deliveryFunctions.rows.every(
        (row) =>
          !row.prosecdef &&
          row.proconfig.some((setting) => setting.startsWith("search_path=")),
      ),
    "Every delivery function uses caller permissions and a pinned search path",
  );
  const deliveryGrants = (
    await db.query(`select
    has_table_privilege('anon','marketplace_delivery_requests','SELECT') as anon_read,
    has_column_privilege('authenticated','marketplace_delivery_requests','buyer_id','INSERT') as forge_owner,
    has_column_privilege('authenticated','marketplace_delivery_requests','status','UPDATE') as raw_status,
    has_function_privilege('anon','advance_delivery_request(uuid,integer,text,jsonb)','EXECUTE') as anon_command`)
  ).rows[0];
  ok(
    Object.values(deliveryGrants).every((value) => value === false),
    "Private delivery data and privileged columns remain inaccessible despite default grants",
  );

  await verifySupportDatabase({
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
  });

  await verifyProductDetailsDatabase({
    db,
    supplier,
    other,
    admin,
    anon,
    ok,
    denied,
  });

  await verifyListingChangesDatabase({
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
  });

  await verifyListingVisibilityDatabase({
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
  });

  const permissions = await db.query(`select
    has_table_privilege('anon', 'public.marketplace_listings', 'INSERT') as anon_write,
    has_table_privilege('authenticated', 'public.marketplace_accounts', 'UPDATE') as role_write,
    has_function_privilege('anon', 'public.review_marketplace_listing(text,integer,text,text)', 'EXECUTE') as anon_review`);
  ok(
    Object.values(permissions.rows[0]).every((value) => value === false),
    "Minimal permissions are enforced despite permissive default grants",
  );
  const policies = await db.query(
    "select relrowsecurity from pg_class where relname like 'marketplace_%' and relkind = 'r'",
  );
  ok(
    policies.rows.length === 8 &&
      policies.rows.every((row) => row.relrowsecurity),
    "All marketplace tables enforce RLS",
  );
  console.log("SUPPLIER DATABASE PASSED —", checks, "checks");
} catch (error) {
  console.error("SUPPLIER DATABASE FAILED", error.message, error.code ?? "");
  process.exitCode = 1;
} finally {
  await db.close();
}
