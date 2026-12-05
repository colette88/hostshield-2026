import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { anniversary } from '../src/lib/commerce';
import { GET as start } from '../src/app/api/access/start/route';
import { GET as callback } from '../src/app/api/access/callback/route';
import { GET as access } from '../src/app/api/access/route';
import { POST as ai } from '../src/app/api/generate/route';
import { POST as webhook, validWebhook } from '../src/app/api/webhooks/whop/route';
import { database, finish, reserve } from '../src/lib/store';

const secret = 'ws_local_whop_webhook_fixture_only';
const origin = 'http://localhost:3000';
const headers = (
  body: string,
  timestamp = String(Math.floor(Date.now() / 1000)),
  id = 'msg_fixture',
) => {
  const signature = createHmac('sha256', secret)
    .update(id + '.' + timestamp + '.' + body)
    .digest('base64');
  return new Headers({
    'webhook-id': id,
    'webhook-timestamp': timestamp,
    'webhook-signature': 'v1,' + signature,
  });
};
test('webhook verifies the original bytes and rejects aged events', () => {
  const raw = '{"example":1}';
  assert.ok(validWebhook(headers(raw), raw, secret));
  assert.equal(validWebhook(headers(raw), raw + ' ', secret), false);
  assert.equal(validWebhook(headers(raw, '1234567890'), raw, secret), false);
});
test('AI route rejects an anonymous caller before provider access', async () => {
  const result = await ai(new NextRequest(origin + '/api/generate', { method: 'POST' }));
  assert.equal(result.status, 401);
  assert.equal(result.headers.get('cache-control'), 'no-store');
});
test(
  'OAuth restoration, expiry, repurchase, refunds and AI concurrency with PostgreSQL',
  { skip: process.env.HOSTSHIELD_TEST_DB !== '1' },
  async (t) => {
    Object.assign(process.env, {
      APP_URL: origin,
      WHOP_ACCOUNT_ID: 'biz_fixture',
      WHOP_CLIENT_ID: 'app_fixture',
      WHOP_PRODUCT_IDS: 'prod_fixture',
      WHOP_VARIANT_IDS: 'plan_fixture',
      WHOP_API_KEY: 'local-only-key-fixture',
      WHOP_WEBHOOK_SECRET: secret,
      SESSION_SECRET: 'a long local fixture value for session security',
      OPENAI_API_KEY: 'fixture',
    });
    const db = await database();
    const suffix = randomUUID().replaceAll('-', '');
    const user = 'user_' + suffix;
    const payment = 'pay_' + suffix;
    const event = 'msg_' + suffix;
    const nextPayment = 'pay_next' + suffix;
    const nextEvent = 'msg_next' + suffix;
    const paid = new Date(Date.now() - 86400000);
    const expiry = new Date(paid);
    expiry.setUTCFullYear(expiry.getUTCFullYear() + 1);
    const nextPaid = new Date(Date.now() - 3600000);
    const nextExpiry = new Date(nextPaid);
    nextExpiry.setUTCFullYear(nextExpiry.getUTCFullYear() + 1);
    let repurchased = false;
    let nextStatus = 'succeeded';
    let substatus = 'succeeded',
      product = 'prod_fixture',
      validAI = true;
    const mock = t.mock.method(
      globalThis,
      'fetch',
      async (address: URL | string, init?: RequestInit) => {
        const url = new URL(String(address));
        if (url.pathname === '/oauth/token') {
          const data = JSON.parse(String(init?.body));
          assert.equal(data.code, 'local-fixture');
          assert.equal(data.code_verifier.length, 43);
          return Response.json({ access_token: 'fixture-token' });
        }
        if (url.pathname === '/oauth/userinfo') {
          assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fixture-token');
          return Response.json({ sub: user });
        }
        if (url.pathname === '/api/v1/payments') {
          assert.equal(url.searchParams.get('user_id'), user);
          assert.equal(url.searchParams.get('account_id'), 'biz_fixture');
          assert.equal(url.searchParams.get('order'), 'paid_at');
          assert.equal(url.searchParams.get('direction'), 'desc');
          const receipts = [
            {
              id: payment,
              account_id: 'biz_fixture',
              product_id: product,
              variant_id: 'plan_fixture',
              user: { id: user },
              billing_reason: 'one_time',
              status: 'paid',
              substatus,
              paid_at: paid.toISOString(),
            },
          ];
          if (repurchased)
            receipts.unshift({
              ...receipts[0],
              id: nextPayment,
              paid_at: nextPaid.toISOString(),
              substatus: nextStatus,
            });
          return Response.json({
            data: receipts,
            page_info: { has_next_page: false, end_cursor: null },
          });
        }
        if (url.hostname === 'api.openai.com')
          return Response.json({
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(
                    validAI ? { draft: 'Fact-based draft', reviewNotes: [] } : { invalid: true },
                  ),
                },
              },
            ],
          });
        throw Error('Unexpected network request.');
      },
    );
    try {
      const auth = start(new Request(origin + '/api/access/start'));
      const state = new URL(auth.headers.get('location')!).searchParams.get('state');
      assert.ok(state);
      const authCookie = auth.headers.get('set-cookie')!.split(';')[0];
      const bad = await callback(
        new NextRequest(origin + '/api/access/callback?code=local-fixture&state=wrong', {
          headers: { cookie: authCookie },
        }),
      );
      assert.match(bad.headers.get('location')!, /access=failed/);
      assert.equal(mock.mock.callCount(), 0);
      const good = await callback(
        new NextRequest(origin + '/api/access/callback?code=local-fixture&state=' + state, {
          headers: { cookie: authCookie },
        }),
      );
      const match = good.headers.get('set-cookie')!.match(/hs_session=[^;]+/);
      assert.ok(match);
      const check = () =>
        access(
          new NextRequest(origin + '/api/access', {
            headers: { cookie: match[0] },
          }),
        ).then((response) => response.json());
      product = 'prod_other';
      assert.equal((await check()).active, false);
      product = 'prod_fixture';
      await db.query('UPDATE hostshield.accounts SET checked_at=NULL WHERE id=$1', [user]);
      assert.deepEqual(await check(), {
        signedIn: true,
        workspaceId: user,
        active: true,
        remaining: 20,
        expiresAt: expiry.toISOString(),
        aiEnabled: true,
      });

      const data = {
        requestId: randomUUID(),
        kind: 'incident',
        text: 'These are factual local notes.',
        context: 'Test report',
        language: 'English',
      };
      const request = (payload: typeof data, requestOrigin = origin) =>
        ai(
          new NextRequest(origin + '/api/generate', {
            method: 'POST',
            headers: {
              cookie: match[0],
              origin: requestOrigin,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          }),
        );
      assert.equal((await request(data, 'https://other.example')).status, 403);
      validAI = false;
      assert.equal((await request(data)).status, 502);
      assert.equal((await check()).remaining, 20);
      validAI = true;
      const success = { ...data, requestId: randomUUID() };
      const first = await request(success);
      assert.equal(first.status, 200);
      assert.equal((await request(success)).status, 200);
      assert.equal((await check()).remaining, 19);
      const parallel = await Promise.all(
        [randomUUID(), randomUUID()].map(async (id) => ({
          id,
          ...(await reserve(user, id, id)),
        })),
      );
      assert.equal(parallel.filter((item) => item.status === 'reserved').length, 1);
      const reserved = parallel.find((item) => item.status === 'reserved')!;
      assert.equal(await finish(user, reserved.id, 'opaque fixture'), true);
      assert.equal(await finish(user, reserved.id, 'opaque fixture'), false);
      assert.equal((await check()).remaining, 18);

      const signInAgain = start(new Request(origin + '/api/access/start'));
      const newState = new URL(signInAgain.headers.get('location')!).searchParams.get('state');
      const restored = await callback(
        new NextRequest(origin + '/api/access/callback?code=local-fixture&state=' + newState, {
          headers: {
            cookie: signInAgain.headers.get('set-cookie')!.split(';')[0],
          },
        }),
      );
      const restoredCookie = restored.headers.get('set-cookie')!.match(/hs_session=[^;]+/)![0];
      const restoredAccess = await access(
        new NextRequest(origin + '/api/access', {
          headers: { cookie: restoredCookie },
        }),
      );
      assert.equal((await restoredAccess.json()).expiresAt, expiry.toISOString());
      assert.equal((await check()).remaining, 18);

      const deliver = (id: string, kind: string, data: object) => {
        const raw = JSON.stringify({
          id,
          type: kind,
          account_id: 'biz_fixture',
          data,
        });
        return webhook(
          new Request(origin + '/api/webhooks/whop', {
            method: 'POST',
            headers: headers(raw, undefined, id),
            body: raw,
          }),
        );
      };
      repurchased = true;
      const concurrentEvents = await Promise.all(
        [1, 2, 3].map(() =>
          deliver(nextEvent, 'payment.succeeded', {
            id: nextPayment,
            user: { id: user },
          }),
        ),
      );
      assert.ok(concurrentEvents.every((response) => response.status === 200));
      const concurrentChecks = await Promise.all([check(), check(), check()]);
      assert.ok(
        concurrentChecks.every(
          (state) => state.remaining === 20 && state.expiresAt === nextExpiry.toISOString(),
        ),
      );
      assert.equal(
        (
          await db.query(
            'SELECT count(*)::int n FROM hostshield.purchase_periods WHERE user_id=$1',
            [user],
          )
        ).rows[0].n,
        2,
      );
      assert.equal(
        (await db.query('SELECT count(*)::int n FROM hostshield.events WHERE id=$1', [nextEvent]))
          .rows[0].n,
        1,
      );
      assert.equal((await request(success)).status, 409);
      const inFlight = randomUUID();
      assert.equal((await reserve(user, inFlight, inFlight)).status, 'reserved');

      // Put the selected pass at its exact database-clock boundary, despite a fresh verification.
      await db.query(
        'UPDATE hostshield.purchase_periods SET expires_at=clock_timestamp() WHERE payment_id=$1',
        [nextPayment],
      );
      assert.equal((await reserve(user, randomUUID(), 'expired')).status, 'denied');
      assert.equal(await finish(user, inFlight, 'too late'), false);
      assert.equal(
        (
          await db.query(
            'SELECT remaining FROM hostshield.purchase_periods WHERE payment_id=$1',
            [nextPayment],
          )
        ).rows[0].remaining,
        20,
      );
      await db.query('UPDATE hostshield.purchase_periods SET expires_at=$2 WHERE payment_id=$1', [
        nextPayment,
        nextExpiry,
      ]);

      nextStatus = 'refunded';
      assert.equal(
        (
          await deliver(event, 'refund.updated', {
            payment: { id: nextPayment, user: { id: user } },
          })
        ).status,
        200,
      );
      assert.equal((await check()).remaining, 18);
      assert.equal((await check()).expiresAt, expiry.toISOString());
      substatus = 'refunded';
      const originalRefund = event + 'refund';
      assert.equal(
        (
          await deliver(originalRefund, 'refund.updated', {
            payment: { id: payment },
          })
        ).status,
        200,
      );
      assert.equal((await check()).active, false);
      substatus = 'dispute_won';
      await db.query('UPDATE hostshield.accounts SET checked_at=NULL WHERE id=$1', [user]);
      assert.equal((await check()).active, true);
      assert.equal((await check()).remaining, 18);

      substatus = 'refunded';
      nextStatus = 'refunded';
      repurchased = false;
      paid.setUTCFullYear(paid.getUTCFullYear() - 2);
      substatus = 'succeeded';
      await db.query('UPDATE hostshield.accounts SET checked_at=NULL WHERE id=$1', [user]);
      assert.equal((await check()).active, false); // The provider still lists a settled, expired payment.
    } finally {
      await db.query('DELETE FROM hostshield.generations WHERE user_id=$1', [user]);
      await db.query('DELETE FROM hostshield.sessions WHERE user_id=$1', [user]);
      await db.query('DELETE FROM hostshield.purchase_periods WHERE user_id=$1', [user]);
      await db.query('DELETE FROM hostshield.accounts WHERE id=$1', [user]);
      await db.query('DELETE FROM hostshield.events WHERE id=ANY($1)', [
        [event, nextEvent, event + 'refund'],
      ]);
      await db.end();
    }
  },
);

test('access anniversaries use calendar months in UTC and clip leap day', () => {
  assert.equal(anniversary('2024-02-29T14:02:03.123Z'), '2025-02-28T14:02:03.123Z');
  assert.equal(anniversary('2023-03-01T14:02:03.123Z'), '2024-03-01T14:02:03.123Z');
});
