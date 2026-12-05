# HostShield Pro

HostShield Pro is Provision Studio’s hospitality operations workspace. Its seven connected tools cover risk and readiness, policies and listings, guest communications, incident preparation, documents, checklists and financial protection. The free demo uses a fictional property and saves nothing to browser storage. Paid workspaces can manage multiple properties. Airbnb filing preparation is optional and uses the user’s own verified filing date.

## Launch

Follow the [browser-only owner launch checklist](docs/OWNER-LAUNCH.md). The existing production domain is `https://hostshield-2026-dusky.vercel.app`. External configuration and real purchase, restore, generation and refund checks are required before public sales.

## Commercial design and privacy

- Whop OAuth uses a signed short-lived HttpOnly state cookie, PKCE and UserInfo subject. Application session tokens are random and stored as hashes in PostgreSQL. Checkout parameters, email and browser storage cannot grant access.
- Access is based on a settled one-time payment for the signed-in user, selling account, allowed product and allowed plan. The pass ends at the UTC calendar anniversary of Whop’s `paid_at`. Sign-in restores the same period and balance. Fully refunded payments and open or lost disputes are ineligible. Partial refunds preserve access. Signed webhook notifications invalidate relevant cached checks and are recorded once. Reads of current Whop payment state remain authoritative if an event is unavailable. A configured paid payment can be checked from any browser. If Whop becomes unavailable, stale checks fail closed.
- Each payment ID has one durable period and credit ledger. A repurchase starts a new period and overlapping periods are not added together. The newest eligible receipt is used. If it is revoked, a still-valid prior receipt keeps its own expiry and remaining balance. Additive schema initialization retains any previous balance tied to an observed purchase. PostgreSQL serializes per-account AI reservations and atomically records validated completions and decrements. There is one generation in flight and a 12-attempt hourly limit per buyer. A successful request ID cannot spend a second credit. Failed or interrupted runs do not consume a credit. Replay results are encrypted and accessible for one hour; expired content is cleared during later usage. Transaction identifiers are retained independently.
- Property details, reports and checklists live in the signed-in account’s browser storage. They do not sync. Use export/import to transfer them. Removing site data can erase the workspace. Users can export before deletion. The free demo never reads or writes those records.
- Optional AI sends selected content and context to OpenAI. Never include sensitive evidence, guest IDs, payment information or access codes. HostShield does not send reports to guests, submit claims, verify legal obligations, or certify safety.
- Purchase eligibility is checked using the [current Whop payments API](https://docs.whop.com/api-reference/payments/list-payments), [OAuth guide](https://docs.whop.com/developer/guides/oauth), and [signed webhook guide](https://docs.whop.com/developer/guides/webhooks). The commercial flow is separate from the platform-independent workspace.

## AI allowance and costs

The offer includes 20 successful AI generations per 12-month purchase period. Unused credits expire with their purchase period. No recurring HostShield charge. Templates and tools consume zero credits. Requests have a bounded payload, a 2,400-token completion cap, and a 24-second provider timeout. Retrying after an explicit provider failure requires a new attempt. Ambiguous client network failures reuse the original request identifier.

At [OpenAI’s GPT-4o-mini pricing](https://openai.com/api/pricing/), USD 0.15 per million input tokens and USD 0.60 per million output tokens, a 4,000-input/1,500-output-token job costs about USD 0.0015, or USD 0.03 for 20. A budgeting ceiling of 16,000 input and 2,400 output tokens is about USD 0.00384 per attempt, or USD 0.0768 for 20 successful attempts, before failed attempts, taxes or price changes. Validate the rate before changing models. Whop publishes a domestic card rate of 2.7% + USD 0.30 (about USD 0.84 on USD 19.99), with other rates depending on payment method, geography and account. The [Whop pricing page](https://whop.com/pricing/) lists published rates. Existing Vercel commercial hosting terms still apply. No new paid service is required by this branch.

## Scraping and policy references

The production source, network call sites and resolved npm dependency tree were reviewed. Application inputs are manually entered property details, supplied text, browser-read workspace JSON and fictional demo data. The only external runtime HTTP integrations are Whop authentication/payment verification and OpenAI processing of selected user-supplied text. There is no website crawler, scraping dependency, automated extraction, browser automation in production, or third-party policy monitoring. Playwright is a development dependency used against the app’s own test pages. The official accommodation links are user-clickable references.


The only platform-specific sources currently presented are Airbnb’s [Host Damage Protection overview](https://www.airbnb.com/help/article/279) and [Host Damage Protection Terms](https://www.airbnb.com/help/article/2869), reviewed December 4, 2026. Their scope and limitations are recorded in `src/lib/references.ts`. No filing deadline is hard-coded. Users enter a date after verifying the terms for their booking. All other findings are general operations guidance. Obtain local professional or regulatory confirmation when needed.

## Development and verification

Use Node 22 or newer. Run `npm ci`, `npm test`, `npm run lint`, `npm run typecheck` and `npm run build`. Run `npm run test:browser` after installing Playwright Chromium. For the database-backed suite, set `HOSTSHIELD_TEST_DB=1` and point `DATABASE_URL` at a disposable PostgreSQL database. The database test uses local PostgreSQL with mocked Whop and OpenAI responses. Browser tests exercise the public demo and anonymous gate and use a fixture for purchased-workspace UI. Live and sandbox provider checks require actual service configuration.
