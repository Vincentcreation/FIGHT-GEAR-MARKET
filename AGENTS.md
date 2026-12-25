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
- Keep the default browser-local demo and existing private review site in demo mode. Automated connected CI uses disposable HTTP doubles and PostgreSQL fixtures; it must never target the hosted pilot.
- Dedicated hosted pilot already exists: `cemfxuyzvgxewbnuldqn` (Fight Gear Market — Pilot), `Vincentcreation's Org`, Canada `ca-central-1`. Its nine existing migrations are applied, with history versions aligned to Git. Reuse this verified project; do not create a duplicate or touch the Client App, recovery-test or coaching-site projects. The creation quote was USD 10/month additional; no other service or upgrade is authorized by that quote.
- Connected staging is published owner-private at `https://fight-gear-market-pilot.jocosegoldfish3.chatgpt.site`, Site `appgprj_6b2e947e4ac48191812dc0c13510338a`, version 1, source `607131980773282edbda895eb3fbee5c37ffca00`. It uses the existing Supabase pilot and three publishable environment values; no privileged key. Reuse both identities. The existing demo Site `appgprj_6af63dce24248191bdb87f4f856b4d1c` remains in demo mode at version 5.
- Auth Site URL and the exact `/account`, `/sell`, `/account/update-password` redirects now point to the connected pilot (saved and verified in Supabase on December 25). Email confirmation is required and anonymous sign-ins remain off. Current phase: configure SMTP and onboard the first verified admin through Auth. The desired admin email and Namecheap domain were requested; do not guess either. Bootstrap checks cover hosted schema, RLS and anonymous REST reads only; real-user roles, email receipt, Storage uploads and restoration still need acceptance. See `REAL-ACCOUNTS.md`. Do not infer those results from CI or give suppliers Supabase organization access.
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
