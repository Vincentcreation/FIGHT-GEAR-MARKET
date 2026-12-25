# Fight Gear Market

Marketplace demo for martial arts equipment and apparel: striking, grappling and everyday training. English storefront, searchable catalog, supplier applications and product management, one-brand simulated orders, and a configurable commission view (1% / 2% / 5%, default 5%).

FGM's launch model focuses on suppliers based in Thailand and direct dispatch from Thailand to North America and other confirmed destinations. Dispatch origin is separate from the country of manufacture: no blanket "Made in Thailand" claim or guaranteed delivery performance is made. Real routes, carriers, tracking, charges and delivery commitments still need supplier confirmation before live sales.

Source plan: [`PLAN-MARKETPLACE.md`](./PLAN-MARKETPLACE.md)

Pilot preparation: [ROADMAP.md](./ROADMAP.md) · [POINT-DE-REPRISE.md](./POINT-DE-REPRISE.md) · [AGENTS.md](./AGENTS.md) · [first supplier checklist](./LAUNCH-READINESS.md#checklist-précise--premier-fournisseur-réel).

## Stack

- Node.js 22 or newer
- Next.js (App Router) + TypeScript
- Client-side cart and orders in `localStorage` (no backend, no payments)
- Optional Supabase Auth and shared supplier listings when connected mode is configured

## Start

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The dev launcher accepts Next's `--hostname` / `--port` and preview-runner
`--host` / `--strictPort` arguments. Bebas Neue and Manrope are bundled through
`next/font/local`, with their licenses in [`src/app/fonts`](./src/app/fonts).
No Google Fonts download is required for development or production builds.

Other scripts:

```bash
npm run build
npm run start
npm run lint
npm run verify:flow           # requires the dev server on :3000
npm run verify:branding       # logo + theme colors at 375px and 1440px
npm run verify:logo-fallback  # simulates logo load failure; text-only home link
npm run verify:storefront     # search, sort, disciplines, gi order and responsive pages
npm run verify:pilot-demo     # mobile filters, keyboard access, cart clarity and workspace priorities
npm run verify:marketplace-storage # untrusted saved cart/order recovery and frozen snapshots
npm run verify:browser-storage # compiled demo: corrupt/full/blocked storage and role navigation
npm run verify:catalog-import # CSV parsing, validation, limits and stable import identities
npm run verify:supplier-import # demo import UI, private drafts and duplicate prevention
npm run verify:delivery       # quote validation and demo fulfilment transitions
npm run verify:delivery-flow  # buyer/supplier demo journey at 375px and 1440px
npm run verify:support        # private support, return quantities and allowed role transitions
npm run verify:operations     # reporting periods, frozen rates, scope and gross demo totals
npm run verify:account-access # profile validation, recovery windows and authenticated writes
npm run verify:product-details # product facts, measurement units and variant/chart consistency
npm run verify:supplier-catalog # scoped inventory filters, pagination and spreadsheet-safe CSV export
npm run verify:listing-changes # private content drafts, roles, revisions and publication rules
npm run verify:listing-visibility # supplier pause/resume, scoped filters and content independence
npm run verify:production     # start a previously built app, run its suite, then stop it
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

21 fictional products across six categories: gloves (weight variants), hand wraps
(length variants), shorts, shin guards, BJJ gis and rashguards (size variants).
Gi defaults use A0 / A1 / A2 when a supplier creates a draft.

The catalog supports text/SKU search, discipline, category and brand filters,
price/name sorting, and an in-stock filter. Filters are encoded in shareable URLs.
The home page uses one compact brand mark, a training hero, discipline cards and
a selection spanning both striking and grappling.

On mobile, the category, discipline and brand controls open from **Filters**;
desktop refinements remain visible. Search follows the URL through back/forward
navigation. The cart shows a total per brand and keeps commission settings in an
optional **Commission demo** panel. An empty supplier workspace links directly to
the first product or CSV import, and admin review queues precede operations.

The product page displays the selected variant's USD price and explains when
all available units are already in the cart. Cart thumbnails and product names
link back to their listing; customers can continue shopping without losing
their cart. Supplier search stays visible, with advanced filters and explanatory
notes in native disclosures. Content-review tasks appear in the operations
queue for admins and, when revisions are needed, the supplier's own brand.

`public/images/demo` contains generated, generic illustrative imagery for the
fictional seed products. These are not supplier photographs. Only demo seed
products receive these images; connected products and supplier drafts use their
own uploaded photos or a placeholder. Replace all sample brands, products and
illustrations with authorized supplier material before real sales.

`/about` introduces FGM, `/help` explains shopping and the preview's limitations,
and `/admin` includes a launch preparation guide. These informational pages do
not claim that unconfirmed shipping, return or legal policies are already active.
See [LAUNCH-READINESS.md](./LAUNCH-READINESS.md) for the remaining launch decisions.

A persistent **DEMO** banner marks the UI as non-production.

Saved carts and simulated order history are checked before use. If browser data
is damaged, usable rows are retained and a recovery notice explains the change;
duplicate cart variants are combined within the allowed quantity limit. Saved
orders keep their historical prices and amounts rather than adopting catalog
prices. This recovery does not reserve stock or repair supplier workspace data.

If automatic browser saves fail because storage is full or blocked, the store
and demo workspaces show a persistent warning instead of crashing. Changes may
remain only in memory; allow storage/free space, then reload before continuing.
Simulated checkout is disabled after a detected marketplace persistence failure.
This is a demo safeguard, not durable shared order storage. The browser regression
suite uses disposable profiles and never clears a person's existing saved data.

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

Local demo accounts (default mode):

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
Supabase project later, apply the migrations in `supabase/migrations` in filename
order, then copy
`.env.example` to `.env.local` and set:

```dotenv
NEXT_PUBLIC_FGM_DATA_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-FGM-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR-PUBLISHABLE-KEY
```

Restart the app after changing these values. Connected mode reads products from
the database, signs in with email/password, and keeps drafts and review comments
private to their brand. Supplier and admin workspaces require an assigned
marketplace account. Buyers use `/account` and do not need a supplier role.

Create the first administrator through Supabase Auth, then assign that verified
Auth user ID using trusted database administration. Replace the example UUID:

```sql
insert into public.marketplace_accounts (user_id, role, name, brand_id)
values ('00000000-0000-4000-8000-000000000001', 'admin',
        'Marketplace administrator', null);
```

Suppliers can then register at `/sell`, confirm their email and submit their brand.
An administrator reviews the request in `/admin`. Approval creates the brand and
supplier account in one transaction. Direct browser writes to brands and account
roles remain disabled. Existing pilot supplier accounts can still be assigned by
trusted database administration when needed.

An admin account uses `role = 'admin'` and `brand_id = null`. The browser only
needs the publishable key. Account and role assignments are protected from
browser writes. Public listing data and private review comments use separate
tables and access policies. Listing revisions prevent stale edits from
overwriting a newer version, and a review decision and its comment are committed
together.

Orders, checkout, and shipping remain simulated in both modes. Inventory is not
reserved or decremented. Quick checkout checks the stock loaded in the browser;
connected delivery requests check current published variants on creation and
acceptance. Supplier invitations, profile-change reviews, inventory reservations
and actual payments are later steps.
The initial brand records are the same three fictional pilot brands as the demo.

### Supplier applications and brand profiles

`/sell` starts supplier onboarding. The default demo provides a **Start application
demo** button and saves its one applicant in this browser. A pending application
is private and locked. An admin can request changes with a note, after which the
applicant can revise and resubmit. Approval adds a public brand profile and a
supplier account together; the new supplier also appears in the demo account picker.
Clearing site data removes this demo state.

Connected mode uses Supabase email/password registration. Configure email
confirmation, password requirements and delivery for the dedicated project before
using real registrations. Allowlist the exact `/sell` confirmation redirect for
each environment (for local development, `http://localhost:3000/sell`). The browser
asks Supabase to return there after email confirmation. A response without a
session shows a confirmation prompt and grants no workspace access. Hosted email
delivery, confirmation redirects and signup anti-abuse settings still need testing
when the dedicated project is activated. No real email was sent during local tests.

Applications collect public brand information and separate private contact details.
The authenticated applicant and marketplace admins can read the application;
anonymous visitors and other suppliers cannot. Authorization comes from database
accounts, never from user-editable Auth metadata. Admins must review the applicant's
identity and authority to represent the brand; the form records an attestation.

The review RPC checks the administrator, locks the pending revision and creates
the brand and supplier assignment atomically. Its privileged provisioning function
is in the private schema with an empty search path and an internal caller check.
The public wrapper uses invoker permissions. Replayed or stale approvals fail;
failed provisioning rolls back the brand, role assignment and application status.
Case-insensitive brand names and slugs are unique. Approved profiles are currently
read-only; later profile changes will need a separate review workflow.

`/brands` lists approved profiles, and `/brands/[slug]` shows their products.
The catalog filters, product brand links, commission sample and cart use these
shared brand records, including newly approved brands. A new brand can publish
its first product through the existing review flow and complete a simulated order.

```bash
npm run verify:supplier-onboarding  # default demo running on :3000
```

### Product photos, variants and inventory

In a draft or rejected listing, suppliers can add/remove variants and edit their
labels, SKUs, USD prices and stock. Each listing needs at least one variant.
Prices allow two decimal places and stock must be a nonnegative whole number.
Pending listings are locked. After approval, only stock can change; the database
also rejects changes to prices, variant identities, photos or other reviewed content.

Upload up to six JPEG, PNG or WebP photos per listing, with a 12 MB source limit.
The browser converts them to WebP, reduces the longest edge to 1600 pixels and
rejects processed files over 2 MB. The first photo is the catalog cover; suppliers
can choose another cover or remove photos before review. Product pages include a
gallery and the review queue shows photos and every variant.

Demo mode stores photo blobs in IndexedDB and listing metadata in localStorage.
Both stay in the same browser. Clearing site data removes the demo content.
Connected mode uses the private `fgm-product-photos` bucket created by the second
migration. Draft photos are limited to their supplier and admins. Visitors can
request five-minute signed links only for photos attached to published listings.
Previously issued links remain usable until they expire. New uploads use unique
paths; attached objects cannot be overwritten or deleted by marketplace policies.
Photo removal detaches metadata before cleanup. Failed cleanup can leave private,
unreferenced uploads; operational cleanup is still needed before launch.

Supplier products without photos keep placeholders. The fictional demo seed
catalog uses the illustrative assets described above.
Out-of-stock variants cannot be added to the cart, cumulative cart quantities
cannot exceed loaded stock, and a stock reduction blocks a stale cart order.
These browser checks support the demo; they do not reserve stock between shoppers.
No hosted project, bucket or database has been created or modified for this step.

### Import a supplier catalog

Approved suppliers can open **Import catalog CSV** in `/supplier`. Download the
template from that screen, replace its sample data, then upload a UTF-8 CSV/TSV
file or paste its contents. **Preview import** groups variants and checks the
entire file before **Create drafts** saves anything. Add photos and submit each
draft through the existing review flow after import.

The columns are `product_key`, `name`, `category`, `summary`, `description`,
`variant_label`, `sku`, `price_usd`, `stock`, and `color`. All column names must
be present; summary/description/color may be blank. Repeat the same product key
and product details on every variant row. Keys are normalized to lowercase and
accept 1–64 letters, digits, hyphens or underscores. SKU text retains leading
zeros. Use a decimal point for USD prices and a nonnegative whole number for
stock. Commas, semicolons, tabs, BOM and quoted multiline fields are supported.

Each import is limited to 512 KB, 25 products and 250 variant rows, with at most
100 variants per product. Unsupported columns (including brand IDs, publication
status and photo URLs), inconsistent product details, duplicate labels/SKUs,
invalid prices and invalid stock block the import. SKUs already loaded for the
current brand are also rejected. This is a creation workflow, not a stock-sync
or update tool; other concurrent workflows do not have a database-wide SKU
uniqueness rule.

Stable brand/key identities prevent a repeated file from creating duplicates,
even if its names or SKUs change. Existing listings are never overwritten.
Connected mode inserts the complete batch in one request under the supplier's
existing RLS policies; a database error rolls back the batch. Demo mode persists
one batch before updating the UI. If an acknowledgement is lost, check the
workspace before retrying with the same product keys. The connected UI test
double exercises both rejected batches and lost acknowledgements; PostgreSQL
tests verify real multi-row rollback, privacy and replay rejection. No hosted
services were activated for this workflow.

### Shipping quotes and demo order tracking

The cart offers **Request demo shipping quote** for each brand, alongside the
existing $18 quick checkout simulation. `/account` provides a separate buyer demo
or connected email/password sign-in and registration. Auth-only buyers need no
marketplace role. Allowlist the exact `/account` confirmation redirect for each
environment as well as `/sell`; confirmation and real email delivery remain untested
until the dedicated hosted project is activated.

The buyer supplies a sample name, country, city and optional postal code. No full
street address is collected. A request snapshots one brand's published products,
SKU, variant, quantity and USD prices, with 1–50 distinct variants and quantities
of 1–99. Suppliers respond in `/supplier/requests` with shipping cost, carrier/service,
estimated business days, quote validity and an import-charge note. Shipping may be
$0–$10,000; validity is 1–30 days; estimates are 1–120 business days.

Buyers review and accept a non-expired quote in `/requests`, producing a **demo**
order. The supplier records a fictional tracking carrier/reference; the buyer can
mark it received. Suppliers may decline open requests with a reason, and buyers
may cancel before acceptance. Admins have read-only oversight in `/admin/requests`.
No email notification, carrier booking, payment, inventory reservation or deduction
occurs. The cart is preserved, and import charges stated in the note are outside
the displayed gear-plus-shipping demo total.

In default demo mode these records stay in localStorage in the same browser and
are not private against someone who controls that browser or its account picker.
Use sample information only. Demo writes re-read current storage and use the
Web Locks API when available to serialize tabs.

Connected mode prepares a private `marketplace_delivery_requests` table. RLS
limits reads to the buyer, the brand's supplier and admins; only participants
perform allowed actions. Column grants deny direct writes to buyer ownership,
price snapshots, statuses, timestamps and history. INVOKER RPCs plus a command
trigger enforce revisions and transitions without a privileged execution path.
Server-owned snapshots ignore client prices. Request UUIDs are insert-only,
replayed commands fail revision checks, and every record has an immutable
simulation flag. After an uncertain response, refresh My requests before retrying.
The connected test double exercises a lost acceptance acknowledgement without
replaying the action. These flows have not been tested on hosted Supabase.

### Private support cases and simulated returns

From a confirmed demo order, **Get help / request a return** opens a case in
`/support`. Order issues are available after demo acceptance; return requests
start only after the buyer marks the demo order received. A return selects
specific variants and quantities, capped by the original order. Product names,
SKUs and reference USD prices come from that order snapshot, even if current
catalog stock is unavailable. Reference item values are not a refund calculation.

Buyers and the brand's supplier share a private conversation. Suppliers can
request details, add demo return instructions and specify who pays demo return
shipping. Only after authorization can the buyer record a fictional return
carrier and reference. Suppliers or admins can close the case with an explanation
and a demo outcome (information, replacement agreed, refund agreed or declined).
No financial transaction, parcel, return label, inventory change or email is
created. Return conditions for live sales still require supplier agreement.

Buyers can request one FGM review per active case. The admin queue at
`/admin/support` filters active escalations; the supplier inbox is
`/supplier/support`. Buyers may withdraw before return tracking is recorded.
Closed conversations are immutable; another case with a new ID may be opened
from the order if more help is needed. A partial unique database index permits
only one active case per order, including competing inserts with different IDs.
Each conversation is limited to 100 entries, reserving the final entry for
resolution or withdrawal, with messages of up to 2,000 characters.

Demo cases stay in localStorage and share the demo account picker's limitations;
use fictional information only. Browser writes preserve the latest stored cases
and serialize tabs through Web Locks where available. In connected mode, the
new migration prepares a private support table with participant/admin RLS,
restricted column grants and INVOKER RPCs plus a command trigger. The database
derives ownership and item snapshots from the parent order; clients cannot
directly edit ownership, status, message history, resolution or return tracking.
Revisions reject stale updates and duplicate command retries. After an uncertain
response, refresh the case and review its conversation before trying again.

`verify:delivery-flow` now also tests the support journey on mobile and desktop:
return request, isolated brand access, information request/reply, FGM review,
authorization, fictional return tracking, demo outcome, closed history, reload
and withdrawal. Connected HTTP-double tests include a lost resolution response,
recovered by refresh without recording a second outcome. PostgreSQL tests execute
the actual grants, policies, quantity checks, active-case constraint, history
guards and role transitions. No hosted Supabase service was activated or tested.
Attachments, live notifications and real refund execution remain future work.

### Admin and supplier operations dashboards

`/admin` now starts with the FGM dashboard, followed by the existing launch guide,
supplier applications and product review queues. `/supplier` shows the same
operations overview scoped to its own brand, followed by product management.
The dashboard is read-only and uses the existing authorized contexts; this step
adds no database migration, privilege, role or hosted service.

Confirmed orders are quotes in accepted, shipped or delivered status. Reports
use the recorded quote acceptance timestamp, not the request creation date.
Choose all loaded records or a rolling 7/30-day period. Confirmed counts, gross gear value,
estimated FGM commission and supplier gear share are in USD. Each order keeps its
original 1%, 2% or 5% rate; its commission is rounded before integer-cent sums.
Shipping is excluded from gear, commission and supplier-share estimates. These
figures are not collected revenue, profit, money owed or payouts. Orders with
resolved demo refund agreements are flagged once without reducing gross totals;
support outcomes have no refund amount or financial ledger. Quick-checkout
simulations remain separate from quote-based orders.

The admin view includes supplier brand rollups. Both views offer a searchable
order register with status filters, ten-row pages and links to order details;
admins can also filter the register by brand. Register filters leave overview
totals unchanged. The priority queue and open customer cases cover all dates,
including old quotes needing a response, expired quotes, accepted orders waiting
for dispatch, support reviews and supplier/product work. FGM escalations come
first for admins, then operational tasks; older updates lead within a priority.
The overview shows up to eight actions and five active cases, with links into
the existing workspaces for complete records and history.

Supplier scope is applied explicitly before calculations, even when a supplier
identity can also read a personal purchase from another brand. Signing out or
switching accounts removes the previous workspace; controls reset for the new
account. Missing or failed marketplace, delivery or support sources hide the
aggregates rather than presenting partial totals as zeros. **Refresh dashboard**
re-reads all three sources. Incomplete confirmed totals or missing acceptance
dates are excluded with a visible note. The minute refresh of elapsed time only
updates reporting windows and quote-expiry indicators; it performs no write.

Dashboard unit tests verify frozen rates, per-order rounding, monetary sums,
acceptance-date boundaries, status exclusions, brand isolation, gross refund
flags, priorities and source immutability. Browser checks cover register filters,
375px/1440px layouts, pagination, refresh, quick-checkout exclusion, scoped role
views and load-error recovery. Connected tests assert that dashboard interactions
do not create API data writes. The dedicated hosted backend remains unactivated.

The overview summarizes the records loaded by the existing contexts. Connected
API row limits can constrain larger datasets; dashboard table pagination does
not fetch further server rows. Before reporting on a large live dataset, add
complete server pagination or transaction-consistent server aggregates and
verify coverage. This preview is not a complete financial reporting system.

### Product specifications, care and size guides

Supplier draft editors include optional **Specifications, care & sizing** fields.
Add up to eight labeled facts, multiline care/fit copy and a product-specific size
guide. Each guide identifies **body** or **product** measurements, has one to four
named columns with explicit cm/in/kg/lb units, and one row per distinct current
variant label (up to 100). Values are source text, including ranges; FGM does not
infer body measurements, convert units or recommend a size automatically.

Saving validates the complete chart. Missing cells, duplicate facts/columns,
missing/extra size rows, unsupported units and oversized fields block the save.
After changing variant labels, **Use current variant labels** preserves matching
measurements, removes obsolete rows and adds empty rows for new labels. Review
the resulting chart before saving. Changing category resets variants and clears
the chart. Disabling the guide keeps specifications, care and fit notes.

Admins see the complete content under **Review product details** before approval.
The public product page shows the reviewed facts, care and fit information, the
measurement basis/units, and a highlight for the selected variant's row. Wide
tables scroll inside their region on mobile. Missing charts have an explicit
fallback and never borrow measurements from another listing or a generic brand
chart. The fictional seed charts are clearly labeled illustrative demo data;
supplier/connected products receive no automatic seed measurements.

The new local migration adds a JSONB `details` column with a server-side validation
constraint. Legacy rows default to empty details. Existing supplier/admin RLS,
revision checks and whole-row guards cover this content: pending or published
copy cannot be directly edited by a supplier, and the initial admin review cannot rewrite the facts.
Stock-only updates preserve reviewed specifications and measurements. CSV import
continues to create drafts without this optional metadata; complete it in the
editor after import. No hosted database or service was changed.

Unit tests cover payload bounds, explicit units, source immutability and complete
variant coverage. Isolated PostgreSQL checks exercise direct invalid writes,
brand privacy, review locks, correction/approval, public read and stock-only
updates. Demo and connected browser suites exercise the full editor/review/public
journey at 375px and 1440px. Hosted-service validation and supplier authorization
of the real facts, labels, measurement method and charts remain launch tasks.

### Corrections to published product content

From a published product editor, **Propose a content update** opens
`/supplier/products/[id]/changes`. The owning supplier can create one active
private proposal, correct the name/summary/description, specifications, care/fit
copy and product-specific size guide, save, then submit the saved version.
Pending proposals are locked until reviewed or withdrawn. Admins compare the
published and proposed content in **Published content updates** on `/admin`.
Requesting changes requires a note; the supplier can correct and resubmit.
Approval publishes the proposed fields together. Applied and withdrawn proposals
remain private, read-only history, and a new proposal starts from current content.
Supplier catalog rows link to their active content update.

The published product stays available throughout review. These proposals do not
edit photos, category, variant identity/labels/SKUs/prices or stock. Suppliers
continue updating stock in the existing product editor, including during content
review. Approval preserves that latest stock. Existing delivery/support item
snapshots retain the original names and prices; new requests use approved content.

The local migration adds a private `marketplace_listing_changes` table and
invoker-only create/advance RPCs. Ownership and the base snapshot come from the
database. Column grants expose only creation references and a guarded command;
RLS isolates brands and denies private reads to visitors and Auth-only buyers.
Every command checks the proposal revision, role and allowed transition. A
separate `content_version` detects stale published content without treating stock
updates as content changes. Approval and publication run in one transaction; a
publication failure rolls back the decision. Admins cannot directly rewrite a
published product, replay an approval or overwrite a newer content version.

Default demo mode stores proposals and supplier listings in one browser-storage
snapshot after first use. It is a local simulation accessible to whoever controls
that browser, not a substitute for RLS. Connected account switches clear proposal
state. Writes use stable references and are never automatically retried after an
uncertain response; **Refresh updates** or **Refresh content queue** recovers the
stored outcome before another action. The queues/history cover loaded rows; API
row caps and server pagination remain considerations for a larger live catalog.

Twenty unit tests exercise the transition rules and immutable fields. Isolated
PostgreSQL checks cover column grants, RLS, direct invalid commands, duplicate
active drafts, stale bases, rollback, stock preservation and old/new order item
snapshots. The product-details browser suite exercises draft persistence,
correction/resubmission, publication, withdrawal history and 375px/1440px layouts
in demo and connected HTTP-double modes. Connected tests also simulate responses
lost after create/approval and recover via refresh. No hosted Supabase migration,
real account, email, payment, shipment or inventory deduction is activated.

### Pause and resume published products

Published supplier product editors include **Shop visibility** controls. The
owning supplier can **Pause product** to hide it from the storefront, brand
pages and direct public product routes, then **Resume product** when ready.
Publication approval and temporary visibility are separate: a paused product
retains its published status, identity, stock, prices, photos and reviewed content.
Drafts, initial reviews and rejected products cannot use these controls to publish.
Admins see the paused state and retain their existing review permissions.

Suppliers can keep updating stock and submitting content corrections while paused.
An admin content approval preserves the pause; only the supplier's explicit
resume restores shop visibility. Supplier catalogs have a separate **Shop
visibility** filter, and inventory-review CSVs include a `shop_visibility` column
(`live`, `paused` or `unpublished`) alongside the publication status.

Paused products are excluded from new delivery requests and from availability
checks before accepting an earlier quote, including when the buyer is also the
owning supplier. Already accepted orders can still ship, be received and enter
support/return workflows using their original immutable item snapshots. A saved
cart retains unavailable items in a clearly marked section excluded from totals
and checkout; they become eligible again when the product resumes. This remains
a simulation without inventory reservation, deduction or real payments.

The local migration adds a pause flag and a guarded visibility command. The
INVOKER RPC requires the current listing revision and an explicit target state;
repeated/stale commands and mixed content/visibility patches are rejected.
Supplier ownership and publication protections remain enforced in PostgreSQL.
RLS hides paused listings and new public photo reads from visitors, Auth-only
buyers and foreign suppliers. Owners/admins retain private access. Previously
issued five-minute photo links expire normally; a pause does not revoke those
existing signed links or copies a visitor already downloaded. Existing tabs and
caches need a refresh to reflect a visibility change. Refresh also recovers an
uncertain write acknowledgement without automatically toggling the product again.

Fourteen unit tests cover visibility, role/revision guards, preserved content and
scoped catalog/CSV behavior. Isolated PostgreSQL checks cover direct-command
restrictions, RLS/photo access, paused stock/content review, pre-acceptance blocks,
already accepted fulfilment/support and restored shopping after resume. Demo and
connected browser suites verify the full UI at 375px/1440px, unavailable saved
carts, actual filtered CSV downloads and content approval while paused. Connected
tests simulate a response lost after pausing and recover through refresh.
No hosted project, migration, photo bucket, email or payment service is activated.

### Supplier catalog workspace

The **Your products** section in `/supplier` searches loaded supplier listings by
name, reference, category or variant SKU. Combine publication status, category,
inventory and content filters; sort by update date, name, total stock or starting
price. Results use ten-row client-side pages. Filter changes return to page one;
account switches reset controls. The three overview figures describe all loaded
listings for the current supplier, independently of filters. Public seed products
are not supplier-created inventory.

Inventory filters distinguish fully unavailable products, variants with 1–3 units
and products with some unavailable variants. The content checklist checks for
summary, description, photos, product facts, care/fit copy and a matching size guide
for size-based products. It is an optional preparation aid, not publication approval,
supplier verification or proof that a referenced photo is accessible. Missing a
guide never borrows another listing's measurements. Existing editors and review
rules still control all writes.

**Export matching inventory CSV** downloads one row per variant across every
matching loaded product, including results beyond the current page. The fixed
fields are listing ID, name, category, publication status, shop visibility, variant label, SKU, USD price,
stock and content gaps. It excludes other brands, review comments, image paths,
applications, private contacts and customer/order data. UTF-8/BOM output supports
quoted, multiline and international text. Formula-like text prefixes, including
after whitespace, receive an apostrophe through Papa Parse's formula escaping.
Import SKU columns as text in a spreadsheet if leading zeros must remain visible.

This export is for inventory review; it is not the catalog import template and
cannot update stock. Use **Import catalog CSV** and its dedicated template to
create private drafts. Filters, sorting, paging and export are read-only.
**Refresh catalog** reloads the existing authorized sources; source failures hide
the catalog and export controls until recovery rather than exporting stale totals.

The view and exports cover records loaded by the existing contexts. API row caps
can constrain larger connected datasets; table paging does not load further server
rows. Complete server pagination or server reporting remains necessary before
claiming a complete large catalog inventory. No database migration, permission,
hosted service or automatic stock update is introduced for this workspace.

Unit tests cover supplier scope, content/stock checks, stable filters/sorts, paging,
CSV round trips, formula escaping and private-field exclusion. Browser suites use
disposable 23-product workspaces and verify page/reset behavior, actual CSV downloads
across all matching pages, account isolation and 375px/1440px layouts. Connected
tests also verify source-error recovery and zero marketplace API writes.

### Account settings and password recovery

The primary navigation includes **Account**. Signed-in buyers, suppliers and admins
can open `/account/settings` to save a profile name, see their sign-in email and
open their existing request/support/workspace pages. The profile name is stored as
Auth `user_metadata.display_name` in connected mode and per demo identity in local
browser storage. It never assigns privileges, edits brand/contact records, changes
the sign-in email, or rewrites existing order snapshots. Authorization continues
to use trusted `marketplace_accounts` rows, never user-editable metadata.

Buyer and supplier sign-in screens link to `/account/forgot-password`. Connected
mode requests an email through the SDK's `resetPasswordForEmail`, using the fixed,
same-origin `/account/update-password` destination. The success message is identical
for known and unknown addresses. A 60-second resend delay is a UI convenience;
configure actual Auth rate limits and abuse protection on the hosted project.

Signup also offers confirmation-email resend, either inline after registration
or at `/account/confirm-email?for=account` (buyer) and `?for=sell` (supplier).
The provider uses `auth.resend` for an existing signup, never account creation or
role assignment. A 60-second UI delay, generic success response, provider rate
errors, safe expired-link notice and paths back to sign-in/new registration are
covered. Buyer signup now confirms the password and uses the same 12–128 character
validation as supplier signup and recovery, including at the SDK boundary.
The SDK consumes incoming signup fragments; the app does not exchange tokens.

See [REAL-ACCOUNTS.md](./REAL-ACCOUNTS.md) for the dedicated-project activation and
hosted acceptance checks. The dedicated `Fight Gear Market — Pilot` project now
exists in `Vincentcreation's Org`, Canada (`cemfxuyzvgxewbnuldqn`), with a quoted
additional cost of USD 10/month. Its nine existing migrations are applied and
history versions match Git; eight tables have RLS. A real Node.js 22 SDK check
reads the public seed brands/catalog and confirms anonymous denial on all six
private tables. Auth requires email confirmation; no real users or emails were
created. This bootstrap does not validate real-user journeys or Storage uploads.
The existing private review remains in demo mode. A separate [owner-private
connected pilot](https://fight-gear-market-pilot.jocosegoldfish3.chatgpt.site) is now
published (Sites version 1) with this project's publishable configuration. Its
footer distinguishes the pilot from the local demo. The illustrated home and
buyer/supplier forms were checked against the real empty catalog, without signup
or real email. The Site URL and three exact Auth redirects are now configured for
this origin; email confirmation remains required and anonymous sign-ins stay off.
Onboard the first verified administrator after preparing email delivery. Configure an appropriate
SMTP service before external supplier registration: Supabase's default test sender
only delivers to project-team addresses; never grant suppliers project access as
an email-delivery workaround.

The password form follows a `PASSWORD_RECOVERY` event from the SDK. A user-bound,
30-minute sessionStorage marker resumes this tab's form after reload; it contains
no credentials and is only a UI state, not an authorization boundary. New callback
attempts, expiry, account changes, sign-out and successful updates discard it.
An invalid incoming link cannot reuse an earlier marker. Callback error descriptions
are not displayed. A recovery fragment arriving on an already-open page triggers
a full reload so the SDK consumes it, including links opened on the same reset page. They
are not parsed into a custom session handler. New passwords
must match and contain 12–128 characters; hosted password policy can impose further
requirements. The form clears password fields after each API attempt. Profile and
password writes revalidate the signed-in user through Auth before `updateUser`.
Unconfirmed responses never trigger an automatic write retry. Reload the profile,
or test sign-in with the new password before requesting a fresh reset link.

Portal refreshes also read the authenticated user so a profile update whose
acknowledgement was lost can be recovered from the service. Settings reset on
account switches, and fresh profile data does not overwrite unsaved name edits.
The default demo offers a persistent sample profile but no password fields or
reset email requests.

Before activating connected accounts, configure the exact recovery URL alongside
`/account` and `/sell` for each environment, verify the email template's redirect,
delivery, expiry, reuse, password policies and session behavior on the dedicated
hosted project. The browser-client flow remains the SDK's implicit flow; no server
callback or PKCE flow is introduced. No hosted Auth settings or real accounts have
been changed, and no real email was sent. Tests use disposable browser contexts,
an HTTP double and fake accounts, not hosted Auth or a real mailbox.

### Local verification

`npm run verify:supplier-database` executes all migrations and checks their
permissions and transitions in an isolated PGlite PostgreSQL instance. It requires
no hosted project. Its Auth identity function and Storage tables are test fixtures.
The tests execute real PostgreSQL policies and triggers, not the hosted Storage service.

`npm run verify:connected-portal` exercises the connected UI in independent
supplier, admin, applicant, buyer and anonymous shopper browser contexts. Its Supabase HTTP
responses are test doubles, so it does not verify hosted Auth, email confirmation or Storage services. To run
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

### Continuous verification

GitHub Actions builds and checks demo and connected modes independently on PRs
and main-branch pushes. It runs the CSV, delivery, support, dashboard and account-access unit checks, database checks and storefront,
supplier, onboarding, import, delivery, purchase, branding and fallback suites in demo mode; the
connected job uses the Supabase HTTP double. Both modes also exercise account settings;
connected checks cover reset requests, callback/reload, password validation/policy,
expired sessions, profile recovery and identity isolation without marketplace writes.
No hosted project or secret is needed.

Outside a managed preview environment, `npm run verify:production` starts the
previously built app on loopback, waits for readiness, runs the matching suite
and stops the server. Build and run with the same mode/environment variables.
Install the test browser first with `npx playwright install --with-deps chromium`.
The default ports are 3000 (demo) and 3001 (connected), overridable with
`FGM_TEST_PORT`. In managed Work Mode, interactive QA uses the daemon-owned preview.
