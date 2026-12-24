# Fight Gear Market — working instructions

## Repository and scope

- Work only in `Vincentcreation/FIGHT-GEAR-MARKET`, independent of ELEVATE / Client App repositories. Verify `git remote -v`, the working tree and PR #2 before editing.
- Continue the existing PR #2 branch, currently `cursor/supplier-portal-draft-flow-14d6`. A local checkout may retain the name `codex/supplier-accounts`; confirm the remote head before updating it. Never force-push over someone else's work.
- Read `ROADMAP.md`, `POINT-DE-REPRISE.md`, `LAUNCH-READINESS.md` and the relevant README sections. Preserve the user's changes and existing business decisions.
- Deliver a convincing supplier demo first: storefront, catalog, product variants/photos, one-brand simulated cart, supplier application/import/catalog management and admin publication. Prefer fixes and simpler navigation over new marketplace features.
- Product UI stays English. Project reports/checklists can be French. Keep the ivory/brick/charcoal identity and broad martial-arts positioning (striking, grappling, training).
- Position FGM around Thailand-based suppliers and planned direct dispatch from Thailand, first to North America and other confirmed destinations. Keep dispatch origin separate from manufacturing origin; supplier location, product manufacturing claims and delivery commitments require their own confirmation.

## Authorization and boundaries

- Continue authorized reversible code, documentation, tests and PR updates autonomously; do not ask for GO between steps.
- Do not merge PRs, deploy to production, change production data/settings, activate hosted services or spend money without explicit user authorization. Do not send supplier outreach/email or real notifications.
- Keep the default browser-local demo. Supabase code/migrations are prepared only; connected automated tests use disposable HTTP doubles and PostgreSQL fixtures, not a hosted project.
- Current authorized phase: prepare real buyer/supplier accounts, including signup, email confirmation/resend, sign-in and recovery. No dedicated FGM project exists yet. Organization selection and any nonzero hosted cost remain pending; never reuse the Client App, recovery-test or coaching-site databases. See `REAL-ACCOUNTS.md` for activation and acceptance checks. Keep the existing private review site in demo mode.
- Preserve the visible DEMO notice, fictional-brand/illustration labels and simulated-order language. Do not claim real payment, worldwide shipping, verified suppliers or commercial terms that have not been agreed.
- Keep published-content review, pause/resume, private contacts, role/brand isolation, revision checks, immutable order/support snapshots and insert-only import semantics. Never bypass RLS or move trusted role assignment into client metadata.
- Do not copy generated illustrations onto supplier products. Real supplier photos/specifications require permission and product-specific confirmation.

## Validation

- Use Node.js 22 and the locked dependencies. No dependency upgrades or new backend work for routine presentation fixes.
- Run lint, TypeScript and affected checks; before closing a pilot preparation change, run all unit tests and the isolated database suite:

```bash
npm run lint
npx tsc --noEmit
node --import tsx --test scripts/*.test.ts
npm run verify:supplier-database
```

- GitHub Actions `Verify marketplace` builds both demo and connected modes and runs the complete production browser suite. Confirm the latest intended commit, both jobs, runtime-error checks and 375px/1440px coverage. A green older run does not validate a new application change.
- Verify the customer, applicant/supplier, foreign supplier and admin journeys. Keep error/empty/loading states, keyboard access, clear prices and usable mobile touch targets.
- In managed Work Mode, use one `sites-preview` daemon and its exact returned URL for interactive QA. Do not start a second app server or standalone Playwright on that host. CI uses `npm run verify:production`; ordinary local environments without a managed preview can use that runner on a previously built app.
- Fonts are bundled in `src/app/fonts` through `next/font/local`, with their SIL licenses. Preserve this deterministic build path; do not reintroduce a build-time Google Fonts download or disable TLS validation. The earlier Google Fonts preview limitation is resolved by these local assets.
- Browser cart/order JSON is untrusted. Preserve valid saved rows and historical order snapshots during recovery; keep the recovery notice and the full/blocked-storage warning. Automatic demo saves must not throw through React effects, and simulated checkout stays disabled after a detected marketplace persistence failure. Run `verify:marketplace-storage`; the demo production suite also runs `verify:browser-storage` in disposable contexts at 375/1440 px.
- Keep temporary screenshots/artifacts out of Git. Record validation evidence and remaining real-service limits; do not call simulated tests production verification of hosted Auth/Storage/payments.

## Completion and continuity

- Update the roadmap and point of reprise with the verified code reference, test evidence, remaining blockers and next bounded step. Avoid endless optional feature additions.
- End with a precise checklist for the first real supplier, distinguishing a demonstration meeting from hosted onboarding and real sales.
- Keep repository documents/code in Git; do not duplicate this synced project into another app or file store.
