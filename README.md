# Fight Gear Market

Marketplace demo for martial arts equipment and apparel, starting with Muay Thai gear. English catalog, cart, one-brand simulated orders, and a configurable commission view (1% / 2% / 5%, default 5%).

Source plan: [`PLAN-MARKETPLACE.md`](./PLAN-MARKETPLACE.md)

## Stack

- Node.js 22 or newer
- Next.js (App Router) + TypeScript
- Client-side cart and orders in `localStorage` (no backend, no payments)
- Optional Supabase Auth and shared supplier listings when connected mode is configured

## Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Other scripts:

```bash
npm run build
npm run start
npm run lint
npm run verify:flow           # requires the dev server on :3000
npm run verify:branding       # logo + theme colors at 375px and 1440px
npm run verify:logo-fallback  # simulates logo load failure; text-only home link
```

Capture/video scripts write to `ARTIFACTS_DIR` when set. Otherwise they use `/opt/cursor/artifacts` if that folder exists, or `./artifacts` locally:

```bash
ARTIFACTS_DIR=./artifacts npm run verify:branding
ARTIFACTS_DIR=./artifacts node scripts/record-purchase-flow.mjs
```

Optional scratch dir override: `OUTPUT_DIR=/tmp/fgm-work`.

## Demo catalog

Three fictional Thai brands:

- **Nak Muay Forge** (Bangkok)
- **Siam Strike Co.** (Chiang Mai)
- **Rama Ringwear** (Phuket)

Categories: gloves (weight variants), shorts (size variants), hand wraps (length variants).

A persistent **DEMO** banner marks the UI as non-production.

## Purchase test scenario

1. Open `/catalog` and filter by brand **Siam Strike Co.** and category **Gloves**.
2. Open **Velocity Training Gloves**, choose **12 oz**, quantity **1**, and add to cart.
3. From the same brand, add **Strike Cut Shorts** in size **M**.
4. Switch brand filter to **Nak Muay Forge**, open **Forge Cotton Wraps**, choose **4.5 m**, add to cart.
5. Open `/cart`. Confirm the multi-brand callout appears.
6. Open `/commission` (or the cart commission panel), switch rates between **1%**, **2%**, and **5%**, and confirm commission and seller amounts update on the items subtotal (shipping excluded). Leave **5%** selected.
7. On `/cart`, place a simulated order for **Siam Strike Co.** only.
8. On the order confirmation page, verify commission math and the note that the other brand remains in the cart.
9. Return to `/cart` and place a separate simulated order for **Nak Muay Forge**.

Expected rules:

- One brand per simulated order
- Commission = rate × items subtotal (before demo shipping)
- Seller amount before fees = items subtotal − commission
- Orders and cart state persist in the browser only

## Supplier portal (first path)

Local demo accounts (no Supabase yet):

1. Open `/portal` and sign in as **Nak Muay Forge supplier**.
2. Create a product draft, then **Submit for review**.
3. Sign out, return to `/portal`, sign in as **Marketplace Admin**.
4. **Approve** the pending listing.
5. Open `/catalog` and confirm the new product appears.
6. Optional isolation check: sign in as **Siam Strike Co. supplier** and confirm you cannot open the other brand’s listing.

```bash
npm run verify:supplier-flow   # requires the app on :3000
```

## Scope note

This repository is independent of ELEVATEFITNESS. Étape 1 storefront is local/demo. The supplier path above is also local until a dedicated Supabase project is connected.

## Connected supplier portal

The default mode still uses the browser demo accounts. To prepare a dedicated
Supabase project later, apply the migration in `supabase/migrations`, then copy
`.env.example` to `.env.local` and set:

```dotenv
NEXT_PUBLIC_FGM_DATA_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-FGM-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR-PUBLISHABLE-KEY
```

Restart the app after changing these values. Connected mode reads products from
the database, signs in with email/password, and keeps drafts and review comments
private to their brand. A signed-in user without a marketplace account sees
“Marketplace access pending”. Access is assigned by the marketplace team.

Create the initial users through Supabase Auth. Assign each verified Auth user ID
with a trusted database administrator. For example, replace the example UUID
before executing this statement in the dedicated FGM database:

```sql
insert into public.marketplace_accounts (user_id, role, name, brand_id)
values ('00000000-0000-4000-8000-000000000001', 'supplier',
        'Supplier name', 'brand-nak-muay-forge');
```

An admin account uses `role = 'admin'` and `brand_id = null`. The browser only
needs the publishable key. Account and role assignments are protected from
browser writes. Public listing data and private review comments use separate
tables and access policies. Listing revisions prevent stale edits from
overwriting a newer version, and a review decision and its comment are committed
together.

Orders, checkout, and shipping remain simulated in both modes. Product photos,
editable inventory, supplier invitations, and actual payments are later steps.
The initial brand records are the same three fictional pilot brands as the demo.

### Local verification

`npm run verify:supplier-database` executes the migration and checks its
permissions and transitions in an isolated PGlite PostgreSQL instance. It requires
no hosted project. Its Auth identity function is a test fixture.

`npm run verify:connected-portal` exercises the connected UI in independent
supplier, admin, and anonymous shopper browser contexts. Its Supabase HTTP
responses are test doubles, so it does not verify a hosted Auth service. To run
it, build and start an isolated local instance with these test values:

```dotenv
NEXT_PUBLIC_FGM_DATA_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fgm_test
```

Run that test instance on port 3001 and run the verification script from another
terminal. The script intercepts its test API requests in the browser. Use
`BASE_URL` to change the app URL. Run the existing demo purchase, supplier, and
branding checks against a default-mode instance.
