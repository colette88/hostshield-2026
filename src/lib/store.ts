import { createHash } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';

const schema = `
  CREATE SCHEMA IF NOT EXISTS hostshield;
  CREATE TABLE IF NOT EXISTS hostshield.accounts (
    id text PRIMARY KEY, remaining integer NOT NULL CHECK (remaining >= 0),
    payment_id text UNIQUE, product_id text, variant_id text, invalidated_at timestamptz, checked_at timestamptz, active boolean NOT NULL DEFAULT false
  );
  CREATE TABLE IF NOT EXISTS hostshield.sessions (
    id text PRIMARY KEY, user_id text NOT NULL, expires_at timestamptz NOT NULL
  );
  CREATE INDEX IF NOT EXISTS hs_session_expiry ON hostshield.sessions (expires_at);
  CREATE TABLE IF NOT EXISTS hostshield.events (
    id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS hostshield.generations (
    user_id text NOT NULL REFERENCES hostshield.accounts(id), id uuid NOT NULL, digest text NOT NULL,
    state text NOT NULL CHECK (state IN ('running','done','failed')), created_at timestamptz NOT NULL DEFAULT now(),
    result text, completed_at timestamptz, PRIMARY KEY(user_id,id)
  );
  ALTER TABLE hostshield.accounts ADD COLUMN IF NOT EXISTS legacy_payment_id text;
  ALTER TABLE hostshield.accounts ADD COLUMN IF NOT EXISTS legacy_remaining integer;
  CREATE TABLE IF NOT EXISTS hostshield.purchase_periods (
    payment_id text PRIMARY KEY, user_id text NOT NULL REFERENCES hostshield.accounts(id),
    paid_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
    remaining integer NOT NULL CHECK (remaining >= 0), CHECK (expires_at > paid_at)
  );
  ALTER TABLE hostshield.generations ADD COLUMN IF NOT EXISTS payment_id text
    REFERENCES hostshield.purchase_periods(payment_id);
  CREATE TABLE IF NOT EXISTS hostshield.purchase_revision (
    singleton boolean PRIMARY KEY CHECK (singleton), revision bigint NOT NULL DEFAULT 0
  );
  INSERT INTO hostshield.purchase_revision(singleton) VALUES(true) ON CONFLICT DO NOTHING;
  CREATE INDEX IF NOT EXISTS hs_generation_age ON hostshield.generations (created_at);
`;
let pool: Pool | undefined;
let initialised: Promise<void> | undefined;
export function hash(text: string) {
  return createHash('sha256').update(text).digest('hex');
}
export async function database() {
  if (!process.env.DATABASE_URL) throw Error('Account storage is unavailable.');
  pool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 4000,
    idleTimeoutMillis: 10000,
    query_timeout: 8000,
  });
  initialised ??= (async () => {
    const client = await pool!.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(557171827)');
      await client.query(schema);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  })().catch((error: unknown) => {
    initialised = undefined;
    throw error;
  });
  await initialised;
  return pool;
}
export async function transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await (await database()).connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
type Reservation =
  | {
      status: 'reserved' | 'busy' | 'empty' | 'denied' | 'limited' | 'conflict' | 'expired';
    }
  | { status: 'replay'; result: string };
export function reserve(user: string, id: string, digest: string): Promise<Reservation> {
  return transaction(async (db) => {
    const account = (
      await db.query(
        `SELECT a.payment_id,p.remaining,
          a.active AND p.paid_at<=clock_timestamp() AND p.expires_at>clock_timestamp()
          AND a.checked_at>clock_timestamp()-interval '2 minutes'
          AND (a.invalidated_at IS NULL OR a.checked_at>a.invalidated_at) AS eligible
        FROM hostshield.accounts a LEFT JOIN hostshield.purchase_periods p USING(payment_id)
        WHERE a.id=$1 FOR UPDATE OF a`,
        [user],
      )
    ).rows[0];
    if (!account?.eligible) return { status: 'denied' };
    await db.query(
      "UPDATE hostshield.generations SET state='failed' WHERE user_id=$1 AND state='running' AND created_at<now()-interval '2 minutes'",
      [user],
    );
    await db.query(
      "UPDATE hostshield.generations SET result=NULL WHERE user_id=$1 AND result IS NOT NULL AND completed_at<now()-interval '1 hour'",
      [user],
    );
    const existing = (
      await db.query(
        'SELECT digest,state,result,payment_id FROM hostshield.generations WHERE user_id=$1 AND id=$2',
        [user, id],
      )
    ).rows[0];
    if (existing) {
      if (existing.digest !== digest || existing.payment_id !== account.payment_id)
        return { status: 'conflict' };
      if (existing.state === 'done')
        return existing.result
          ? { status: 'replay', result: existing.result }
          : { status: 'expired' };
      return { status: existing.state === 'running' ? 'busy' : 'conflict' };
    }
    if (account.remaining < 1) return { status: 'empty' };
    const activity = (
      await db.query(
        "SELECT count(*)::int count, bool_or(state='running') running FROM hostshield.generations WHERE user_id=$1 AND created_at>now()-interval '1 hour'",
        [user],
      )
    ).rows[0];
    if (activity.running) return { status: 'busy' };
    if (activity.count >= 12) return { status: 'limited' };
    await db.query(
      "INSERT INTO hostshield.generations(user_id,id,digest,state,payment_id) VALUES($1,$2,$3,'running',$4)",
      [user, id, digest, account.payment_id],
    );
    return { status: 'reserved' };
  });
}
export function finish(user: string, id: string, result: string | null) {
  return transaction(async (db) => {
    await db.query('SELECT id FROM hostshield.accounts WHERE id=$1 FOR UPDATE', [user]);
    const updated = await db.query(
      `UPDATE hostshield.generations g
       SET state=CASE WHEN eligible.charge THEN 'done' ELSE 'failed' END,
           result=CASE WHEN eligible.charge THEN $3 ELSE NULL END, completed_at=clock_timestamp()
       FROM (
         SELECT job.id, $3::text IS NOT NULL AND a.active AND a.payment_id=job.payment_id
           AND p.paid_at<=clock_timestamp() AND p.expires_at>clock_timestamp() AND p.remaining>0
           AND (a.invalidated_at IS NULL OR a.checked_at>a.invalidated_at) AS charge
         FROM hostshield.generations job JOIN hostshield.accounts a ON a.id=job.user_id
         LEFT JOIN hostshield.purchase_periods p ON p.payment_id=job.payment_id
         WHERE job.user_id=$1 AND job.id=$2
       ) eligible
       WHERE g.user_id=$1 AND g.id=eligible.id AND g.state='running'
       RETURNING g.state,g.payment_id`,
      [user, id, result],
    );
    if (updated.rows[0]?.state !== 'done') return false;
    await db.query(
      'UPDATE hostshield.purchase_periods SET remaining=remaining-1 WHERE payment_id=$1',
      [updated.rows[0].payment_id],
    );
    return true;
  });
}
