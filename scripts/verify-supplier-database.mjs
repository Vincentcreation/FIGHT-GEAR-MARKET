import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
  // Only the Supabase auth identity surface is stubbed; policies and triggers run in PostgreSQL.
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
  `);
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/20261220174352_supplier_accounts.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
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
  ok(
    (
      await supplier(() =>
        db.query(
          "update marketplace_listings set name = 'edit after approval' returning id",
        ),
      )
    ).rows.length === 0,
    "Published listing is locked",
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
