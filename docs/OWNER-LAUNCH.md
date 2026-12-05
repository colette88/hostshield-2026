# HostShield Pro owner launch checklist

Work through these steps in order. Keep [PR #6](https://github.com/colette88/hostshield-2026/pull/6) in draft until the preview checks pass. The checklist uses browser dashboards and checkout pages.

## 1. Create HostShield Pro in the existing Whop business

1. Open the [Whop dashboard](https://whop.com/dashboard), switch to **Provision Studio**, and open **Products → New product**. Create **HostShield Pro** as browser-based business software. Keep the product and checkout private or unlisted during verification.
2. Add a **One-time** pricing option at **USD 19.99**, with no renewal, trial or multiple-quantity purchase. Select expiration-based access and enter **365 days** if the dashboard takes days. Whop represents membership duration as whole days. HostShield grants exactly **12 calendar months** from the settled payment, using UTC and February 28 for a February 29 anniversary. A leap year can cause the Whop membership date to differ by one day. HostShield uses Whop sign-in and the payment receipt through the app expiry. Keep the commercial copy clear about which date controls.
3. Use this description for the HostShield offer: “USD 19.99 one-time payment for 12 months of HostShield Pro from purchase. Includes 20 successful AI-assisted generations and unlimited standard tools during your pass. No automatic renewal. You may buy a new pass after expiry.” Publish this allowance only once AI verification passes.
4. Copy the **hosted checkout URL** from the pricing option and record the selling account ID `biz_…`, product ID `prod_…`, and pricing variant ID `plan_…` from their dashboard records. They are public identifiers. Keep the unlisted link within the testing group for now. Confirm the checkout page shows one payment and the intended product. If the dashboard cannot create an expiring one-time option, stop and ask Whop support to enable or confirm the setting before selling.

Whop documents [one-time variants and expiration days](https://docs.whop.com/api-reference/variants/create-variant), [payment collection timestamps and status](https://docs.whop.com/api-reference/payments/list-payments), and [signed webhook delivery](https://docs.whop.com/developer/guides/webhooks). Whop's payment model supports a one-off charge. HostShield fulfils and enforces the exact calendar-year duration. A new settled purchase starts its own period with 20 credits. Overlapping periods do not stack, and the newest eligible receipt is used. Advise buyers to repurchase after expiry.

## 2. Set up the isolated preview before testing

1. In [Vercel → HostShield](https://vercel.com/colettesprojects/hostshield-2026), open the latest PR deployment. Copy the stable **branch preview hostname** and use that same hostname throughout this checklist. Confirm **Settings → Domains** lists `https://hostshield-2026-dusky.vercel.app` for production. Use the existing project.
2. In **Storage**, use an isolated preview database or eligible Neon branch. Bind its **pooled** connection string to Preview as the sensitive `DATABASE_URL`. Keep the existing production `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and `SESSION_SECRET` in Production. HostShield reads the pooled URL and automatically makes additive schema changes on first authenticated use. The direct URL is unused and can stay configured. No SQL editor or migration command is required.
3. In the [Whop sandbox dashboard](https://sandbox.whop.com/dashboard/developer), repeat step 1 with sandbox identifiers and checkout. In **Developer → Apps**, create or select a sandbox OAuth app, enable sign-in with the `openid` scope, and register exactly `https://PREVIEW_HOST/api/access/callback`. Copy its non-secret `app_…` client ID. Hosts and values are environment-specific. The integration uses public-client PKCE and does not require an OAuth client secret.
4. Under **Developer → API keys**, create a **sandbox selling-account** key with `payment:basic:read`. Copy its sensitive value directly into the password manager or Vercel. The lookup is seller-scoped and has no write permissions.
5. Under **Developer → Webhooks**, create an account-scoped webhook targeting `https://PREVIEW_HOST/api/webhooks/whop`. Select `payment.succeeded`, `refund.created`, `refund.updated`, `dispute.created` and `dispute.updated`. Pin API version date `2026-12-04-2` if selectable. Keep its literal sensitive `ws_…` signing secret. Use the dashboard's event permissions. If asked to specify them, the event families use `webhook_receive:payments`, `webhook_receive:refunds` and `webhook_receive:disputes` and the read dependencies shown on the linked event docs. These are webhook grants. Keep the runtime payment key read-only. [Payment event](https://docs.whop.com/api-reference/payments/payment-succeeded) · [Refund event](https://docs.whop.com/api-reference/legacy/refunds/refund-updated) · [Dispute event](https://docs.whop.com/api-reference/disputes/dispute-updated)
6. If Vercel protects Preview, give the tester access via the deployment's **Share** controls. For Whop webhook delivery, use **Settings → Deployment Protection → Protection Bypass for Automation** and append `?x-vercel-protection-bypass=YOUR_BYPASS_SECRET` privately to the **preview** webhook URL. Treat it as a secret. Keep the OAuth callback and `APP_URL` free of bypass parameters. For a fresh test profile, establish preview access before starting Whop OAuth. Confirm webhook delivery returns an application response, rather than a Vercel authentication redirect. [Vercel automation bypass](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)

## 3. Enter preview variables and redeploy preview

Open **Vercel → HostShield → Settings → Environment Variables**. Select **Preview** and scope values to the PR branch where Vercel offers branch selection. Save and redeploy the PR deployment from **Deployments** to apply the settings.

| Variable | Preview value and where it comes from |
| --- | --- |
| `APP_URL` | Exact `https://PREVIEW_HOST`, without a path or query |
| `DATABASE_URL` | **Sensitive.** Isolated Neon pooled preview connection string |
| `SESSION_SECRET` | **Sensitive.** Independent random value of at least 32 characters generated in the password manager |
| `WHOP_ACCOUNT_ID` | Sandbox selling account `biz_…` |
| `WHOP_PRODUCT_IDS` | Sandbox product `prod_…` |
| `WHOP_VARIANT_IDS` | Sandbox one-time pricing variant `plan_…` |
| `WHOP_CHECKOUT_URL` | Sandbox hosted HTTPS checkout from the pricing option |
| `WHOP_CLIENT_ID` | Sandbox OAuth app `app_…` |
| `WHOP_API_KEY` | **Sensitive.** Sandbox selling-account API key |
| `WHOP_WEBHOOK_SECRET` | **Sensitive.** Literal signing secret for this webhook |
| `WHOP_SANDBOX` | `true` |
| `HOSTSHIELD_PRICE_CENTS` | `1999` |
| `OPENAI_API_KEY` | **Sensitive.** Preview OpenAI key with API billing enabled. Required to verify and deliver the advertised AI allowance |
| `OPENAI_MODEL` | `gpt-4o-mini` |

The app issues 20 credits per qualifying payment. There is no credit-count variable or billing automation to set up.

## 4. Verify the preview before merging

1. Open the preview landing page, confirm pricing, and complete a demo task. In a separate profile, sign in as a sandbox non-buyer and confirm the paid workspace stays locked.
2. Buy through the sandbox checkout using `4242 4242 4242 4242`, any future expiry, any three-digit CVC and a billing address. Confirm the settled sale, buyer, plan and payment timestamp in Whop. Open `/workspace`, choose **Sign in with Whop**, and confirm the workspace shows the calendar-year expiry and 20 credits. Look at Whop's webhook deliveries for a signed HTTP 200.
3. Generate one valid AI draft with fictional notes and verify the balance is 19. Try an invalid or too-short input and confirm the balance is unchanged. Sign out, open a fresh browser profile with preview access, restore with the same sandbox buyer, and confirm the exact same expiry and 19 credits.
4. From the sandbox sale, open **Payments → the test payment → Refund** and issue a full refund. After Whop shows the succeeded refund, confirm the refund webhook returned HTTP 200 and `/workspace` relocks. Use **Recheck purchase** or allow the access poll to refresh. If Whop shows retry controls in webhook deliveries, resend an event and verify the balance and dates still derive from the receipt. Test buying the same pass again with the same sandbox buyer after the refunded membership is ended, and confirm the distinct receipt creates a new 20-credit period.
5. If Whop prevents buying the same one-time variant after access expires, confirm with Whop support whether a fresh checkout link or a separate 365-day one-time repurchase variant permits repeat purchase. Verify the replacement checkout in sandbox, then add the approved `plan_…` to `WHOP_VARIANT_IDS` (comma-separated) and point the checkout setting at the verified link while retaining prior eligible plan IDs. If sandbox OAuth, refund controls, or the repurchase flow cannot be verified, keep the PR in draft until the equivalent flow succeeds with an owner-approved unlisted live test on a protected preview with isolated storage. Do not use automatic renewal as a substitute.

Sandbox card purchases and refunds use no real funds. A successful preview AI draft uses a small amount of billable OpenAI usage. Before any live checkout, budget for the USD 19.99 test charge plus applicable buyer tax or fees. Confirm which taxes and payment fees Whop returns on refund. Whop's published domestic card processing rate of 2.7% + USD 0.30 is about USD 0.84 on this price, before other applicable fees. [Whop sandbox](https://docs.whop.com/developer/guides/sandbox) · [Whop pricing](https://whop.com/pricing/) · [OpenAI pricing](https://openai.com/api/pricing/)

## 5. Configure production before merging

1. In the existing Provision Studio business, use the live product from step 1. Create/select the production OAuth app and register exactly `https://hostshield-2026-dusky.vercel.app/api/access/callback` with `openid`. Create a live account API key and webhook with the settings from step 2. The live webhook URL is `https://hostshield-2026-dusky.vercel.app/api/webhooks/whop`.
2. In Vercel’s **Production** environment, reuse the existing pooled database and session secret. Confirm `APP_URL=https://hostshield-2026-dusky.vercel.app`, then add the production Whop values from the same variable table, `WHOP_SANDBOX=false`, `HOSTSHIELD_PRICE_CENTS=1999` and the production OpenAI settings. Use separate live credentials. Keep the offer unlisted. The old production deployment will answer the new webhook route only after the upgraded deployment is published.
3. After the preview evidence and checks are green, review PR #6 and authorize the merge. Confirm Vercel marks that exact merge deployment **Ready** on the intended production domain.

## 6. Verify production before opening sales

Repeat the checkout, expiry, fresh-browser restoration, single AI charge and full refund checks on the canonical domain using an owner-controlled buyer and the unlisted checkout. Verify the live webhook returns HTTP 200 and the refunded buyer is locked out. Keep the offer unlisted if any step fails. Open public sales only after all checks pass. Retire any temporary preview bypass secret when it is no longer needed.
