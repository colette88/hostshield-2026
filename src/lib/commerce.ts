import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { database, hash, transaction } from './store';
import { includedCredits } from './offer';

export const userId = z.string().regex(/^user_[A-Za-z0-9]{1,100}$/);
const productId = z.string().regex(/^prod_[A-Za-z0-9]{1,100}$/);
const variantId = z.string().regex(/^plan_[A-Za-z0-9]{1,100}$/);

export function configuration() {
  const account = z
    .string()
    .regex(/^biz_[A-Za-z0-9]{1,100}$/)
    .parse(process.env.WHOP_ACCOUNT_ID);
  const app = z
    .string()
    .regex(/^app_[A-Za-z0-9]{1,100}$/)
    .parse(process.env.WHOP_CLIENT_ID);
  const products = z
    .array(productId)
    .nonempty()
    .max(12)
    .parse(process.env.WHOP_PRODUCT_IDS?.split(',').map((s) => s.trim()));
  const variants = z
    .array(variantId)
    .nonempty()
    .max(24)
    .parse(process.env.WHOP_VARIANT_IDS?.split(',').map((s) => s.trim()));
  const key = z.string().min(16).parse(process.env.WHOP_API_KEY);
  const origin = new URL(z.string().url().parse(process.env.APP_URL));
  const secret = z.string().min(32).parse(process.env.SESSION_SECRET);
  if (
    origin.username ||
    origin.password ||
    origin.href !== origin.origin + '/' ||
    (origin.protocol !== 'https:' &&
      origin.hostname !== 'localhost' &&
      origin.hostname !== '127.0.0.1')
  )
    throw Error('HTTPS is required.');
  const host =
    process.env.WHOP_SANDBOX === 'true' ? 'https://sandbox-api.whop.com' : 'https://api.whop.com';
  return {
    account,
    app,
    products,
    variants,
    key,
    origin: origin.origin,
    secret,
    host,
  };
}
export const accessResponse = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const token = () => randomBytes(32).toString('base64url');
const secure = () => process.env.NODE_ENV === 'production';
export const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: secure(),
  path: '/',
});
export const sessionCookie = 'hs_session';
export function oauthSignature(value: string) {
  return createHmac('sha256', configuration().secret).update(value).digest('base64url');
}
export function equals(a: string, b: string) {
  const left = Buffer.from(a),
    right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export async function createSession(user: string) {
  const value = token();
  const db = await database();
  await db.query('DELETE FROM hostshield.sessions WHERE expires_at<now()');
  await db.query(
    "INSERT INTO hostshield.sessions(id,user_id,expires_at) VALUES ($1,$2,now()+interval '30 days')",
    [hash(value), user],
  );
  return value;
}
export async function sessionUser(value?: string) {
  if (!value || !/^[-\w]{43}$/.test(value)) return null;
  const db = await database();
  const result = await db.query(
    'SELECT user_id FROM hostshield.sessions WHERE id=$1 AND expires_at>now()',
    [hash(value)],
  );
  return userId.safeParse(result.rows[0]?.user_id).data ?? null;
}

const payments = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      status: z.string(),
      substatus: z.string(),
      paid_at: z.iso.datetime({ offset: true }).nullable(),
      account_id: z.string().nullable(),
      product_id: z.string().nullable(),
      variant_id: z.string().nullable(),
      billing_reason: z.string().nullable(),
      user: z.object({ id: z.string() }).nullable(),
    }),
  ),
  page_info: z.object({
    has_next_page: z.boolean(),
    end_cursor: z.string().nullable(),
  }),
});
const accepted = new Set([
  'succeeded',
  'partially_refunded',
  'dispute_won',
  'dispute_warning_closed',
  'resolution_won',
]);
export function anniversary(paid: string) {
  const expiry = new Date(paid);
  const month = expiry.getUTCMonth();
  expiry.setUTCFullYear(expiry.getUTCFullYear() + 1);
  if (expiry.getUTCMonth() !== month) expiry.setUTCDate(0); // February 29 → February 28
  return expiry.toISOString();
}
async function getPurchase(user: string, config: ReturnType<typeof configuration>, at: number) {
  const url = new URL('/api/v1/payments', config.host);
  url.search = new URLSearchParams({
    mode: 'account_sales',
    account_id: config.account,
    user_id: user,
    first: '50',
    status: 'paid',
    billing_reason: 'one_time',
    order: 'paid_at',
    direction: 'desc',
  }).toString();
  const signal = AbortSignal.timeout(8000);
  for (let page = 0; page < 10; page++) {
    const result = await fetch(url, {
      headers: {
        Authorization: 'Bearer ' + config.key,
        'Api-Version-Date': '2026-12-04-2',
      },
      cache: 'no-store',
      signal,
      redirect: 'error',
    });
    if (!result.ok) throw Error('Whop could not verify access. Please retry.');
    const parsed = payments.parse(await result.json());
    const match = parsed.data.find(
      (p) =>
        p.account_id === config.account &&
        p.user?.id === user &&
        p.product_id &&
        config.products.includes(p.product_id) &&
        p.variant_id &&
        config.variants.includes(p.variant_id) &&
        p.billing_reason === 'one_time' &&
        p.status === 'paid' &&
        accepted.has(p.substatus) &&
        p.paid_at !== null &&
        Date.parse(p.paid_at) <= at &&
        Date.parse(anniversary(p.paid_at)) > at,
    );
    if (match?.paid_at)
      return {
        ...match,
        paid_at: match.paid_at,
        expiresAt: anniversary(match.paid_at),
      };
    const last = parsed.data.at(-1);
    if (last?.paid_at && Date.parse(anniversary(last.paid_at)) <= at) return null;
    if (!parsed.page_info.has_next_page) return null;
    if (
      !parsed.page_info.end_cursor ||
      parsed.page_info.end_cursor === url.searchParams.get('after')
    )
      break;
    url.searchParams.set('after', parsed.page_info.end_cursor);
  }
  throw Error('Whop could not complete the purchase check.');
}

type AccessRow = {
  product_id: string | null;
  variant_id: string | null;
  active: boolean;
  fresh: boolean;
  eligible: boolean;
  remaining: number | null;
  expires_at: Date | null;
};
const accessQuery = `
  SELECT a.product_id,a.variant_id,a.active,
    a.checked_at>clock_timestamp()-interval '30 seconds'
      AND (a.invalidated_at IS NULL OR a.checked_at>a.invalidated_at) AS fresh,
    a.active AND p.paid_at<=clock_timestamp() AND p.expires_at>clock_timestamp() AS eligible,
    p.remaining,p.expires_at
  FROM hostshield.accounts a LEFT JOIN hostshield.purchase_periods p USING(payment_id)
  WHERE a.id=$1`;
const inactive = { active: false, remaining: 0, expiresAt: null };
function accessResult(row: AccessRow | undefined, config: ReturnType<typeof configuration>) {
  if (!row?.fresh) return null;
  if (!row.active) return inactive;
  if (
    !row.eligible ||
    !row.product_id ||
    !row.variant_id ||
    !config.products.includes(row.product_id) ||
    !config.variants.includes(row.variant_id)
  )
    return null;
  return {
    active: true,
    remaining: row.remaining ?? 0,
    expiresAt: row.expires_at?.toISOString() ?? null,
  };
}
export async function entitlement(user: string) {
  const config = configuration();
  const db = await database();
  const cached = accessResult((await db.query<AccessRow>(accessQuery, [user])).rows[0], config);
  if (cached) return cached;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { revision, observed } = (
      await db.query<{ revision: string; observed: string }>(
        'SELECT revision,clock_timestamp()::text observed FROM hostshield.purchase_revision',
      )
    ).rows[0];
    const purchase = await getPurchase(user, config, Date.parse(observed));
    const result = await transaction(async (client) => {
      const current = (
        await client.query('SELECT revision FROM hostshield.purchase_revision FOR UPDATE')
      ).rows[0].revision;
      if (current !== revision) return null;
      await client.query(
        'INSERT INTO hostshield.accounts(id,remaining) VALUES($1,0) ON CONFLICT DO NOTHING',
        [user],
      );
      const account = (
        await client.query(
          'SELECT payment_id,remaining,legacy_payment_id,legacy_remaining,checked_at>$2::timestamptz AS newer FROM hostshield.accounts WHERE id=$1 FOR UPDATE',
          [user, observed],
        )
      ).rows[0];
      if (account.newer)
        return accessResult((await client.query<AccessRow>(accessQuery, [user])).rows[0], config);
      if (!purchase) {
        await client.query(
          'UPDATE hostshield.accounts SET active=false,checked_at=$2 WHERE id=$1',
          [user, observed],
        );
        return inactive;
      }
      if (account.payment_id && !account.legacy_payment_id) {
        await client.query(
          `UPDATE hostshield.accounts SET legacy_payment_id=payment_id,legacy_remaining=remaining
           WHERE id=$1 AND NOT EXISTS (SELECT 1 FROM hostshield.purchase_periods WHERE payment_id=$2)`,
          [user, account.payment_id],
        );
      }
      const previousBalance =
        account.payment_id === purchase.id && !account.legacy_payment_id
          ? account.remaining
          : account.legacy_payment_id === purchase.id
            ? account.legacy_remaining
            : includedCredits;
      await client.query(
        `INSERT INTO hostshield.purchase_periods(payment_id,user_id,paid_at,expires_at,remaining)
         VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [
          purchase.id,
          user,
          purchase.paid_at,
          purchase.expiresAt,
          Math.min(previousBalance, includedCredits),
        ],
      );
      const period = (
        await client.query(
          'SELECT user_id,paid_at=$2::timestamptz AS same_time FROM hostshield.purchase_periods WHERE payment_id=$1',
          [purchase.id, purchase.paid_at],
        )
      ).rows[0];
      if (period.user_id !== user || !period.same_time) throw Error('Purchase identity changed.');
      await client.query(
        `UPDATE hostshield.accounts SET payment_id=$2,product_id=$3,variant_id=$4,checked_at=$5,active=true
         WHERE id=$1`,
        [user, purchase.id, purchase.product_id, purchase.variant_id, observed],
      );
      return accessResult((await client.query<AccessRow>(accessQuery, [user])).rows[0], config);
    });
    if (result) return result;
  }
  throw Error('Purchase check changed in progress. Please retry.');
}
