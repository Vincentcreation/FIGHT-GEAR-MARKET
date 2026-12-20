import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const users = {
  supplier: "00000000-0000-4000-8000-000000000001",
  other: "00000000-0000-4000-8000-000000000002",
  admin: "00000000-0000-4000-8000-000000000003",
  unassigned: "00000000-0000-4000-8000-000000000004",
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
    policies.rows.length === 4 &&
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
