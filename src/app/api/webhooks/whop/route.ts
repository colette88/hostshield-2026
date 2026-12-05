import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { accessResponse, equals, userId } from '../../../../lib/commerce';
import { transaction } from '../../../../lib/store';
import { readText } from '../../../../lib/server';
const types = [
  'payment.succeeded',
  'refund.created',
  'refund.updated',
  'dispute.created',
  'dispute.updated',
];
const envelope = z.object({
  id: z.string().min(1).max(120),
  type: z.string(),
  account_id: z.string().optional(),
  company_id: z.string().optional(),
  data: z.record(z.string(), z.unknown()),
});
export function validWebhook(headers: Headers, raw: string, secret: string, now = Date.now()) {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  if (
    !id ||
    id.length > 120 ||
    !timestamp ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(now / 1000 - Number(timestamp)) > 300
  )
    return false;
  const expected = createHmac('sha256', secret)
    .update(id + '.' + timestamp + '.' + raw)
    .digest('base64');
  return (headers.get('webhook-signature') ?? '')
    .split(/\s+/)
    .some((value) => value.startsWith('v1,') && equals(value.slice(3), expected));
}
export async function POST(request: Request) {
  const secret = process.env.WHOP_WEBHOOK_SECRET;
  if (!secret || !process.env.WHOP_ACCOUNT_ID)
    return accessResponse({ error: 'Webhook unavailable.' }, 503);
  try {
    const raw = await readText(request, 128000);
    if (!validWebhook(request.headers, raw, secret))
      return accessResponse({ error: 'Invalid signature.' }, 401);
    const event = envelope.parse(JSON.parse(raw));
    if (event.id !== request.headers.get('webhook-id'))
      return accessResponse({ error: 'Invalid event identity.' }, 400);
    const account = event.account_id ?? event.company_id ?? event.data.account_id;
    if (account !== process.env.WHOP_ACCOUNT_ID || !types.includes(event.type))
      return accessResponse({ received: true });
    await transaction(async (db) => {
      const inserted = await db.query(
        'INSERT INTO hostshield.events(id) VALUES($1) ON CONFLICT DO NOTHING',
        [event.id],
      );
      if (!inserted.rowCount) return;
      const data = z
        .object({
          id: z.string().optional(),
          payment_id: z.string().optional(),
          user: z.object({ id: userId }).nullish(),
          buyer: z.object({ user_id: userId.nullish() }).nullish(),
          payment: z
            .object({
              id: z.string(),
              user: z.object({ id: userId }).nullish(),
            })
            .nullish(),
        })
        .parse(event.data);
      const success = event.type === 'payment.succeeded';
      const paymentId = success ? data.id : (data.payment?.id ?? data.payment_id);
      const user = data.user?.id ?? data.payment?.user?.id ?? data.buyer?.user_id;
      await db.query('UPDATE hostshield.purchase_revision SET revision=revision+1');
      if (paymentId || user) {
        await db.query(
          `UPDATE hostshield.accounts SET invalidated_at=clock_timestamp()
           WHERE payment_id=$1 OR id=$2`,
          [paymentId ?? null, user ?? null],
        );
      } else {
        await db.query(
          'UPDATE hostshield.accounts SET invalidated_at=clock_timestamp() WHERE active',
        );
      }
    });
    return accessResponse({ received: true });
  } catch (error) {
    if (
      error instanceof SyntaxError ||
      error instanceof z.ZodError ||
      error instanceof RangeError
    )
      return accessResponse({ error: 'Invalid event.' }, 400);
    return accessResponse({ error: 'Webhook temporarily unavailable.' }, 503);
  }
}
