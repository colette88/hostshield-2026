import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deadline, claimInput, auditInput } from '../src/lib/domain';
import { generate, seal, unseal } from '../src/lib/server';
import {
  assessment,
  auditText,
  calculate,
  documentText,
  emptyWorkspace,
  guestMessage,
  newProfile,
  money,
  questions,
  workspaceSchema,
} from '../src/lib/workspace';
import { airbnbReferences } from '../src/lib/references';

test('calendar planning handles leap days, rollover and overdue dates', () => {
  assert.deepEqual(deadline('2024-02-20', 14, '2024-03-01'), { date: '2024-03-05', remaining: 4 });
  assert.deepEqual(deadline('2026-12-20', 30, '2027-01-20'), { date: '2027-01-19', remaining: -1 });
  assert.equal(deadline('2026-03-01', 14, '2026-03-15').remaining, 0);
});
test('legacy input checks reject invalid dates, punitive amounts and short text', () => {
  const base = {
    category: 'Furniture / Surface Damage',
    checkout: '2026-02-30',
    cost: 100,
    notes: 'The cleaner observed a broken table after checkout.',
  };
  assert.equal(claimInput.safeParse(base).success, false);
  assert.equal(claimInput.safeParse({ ...base, checkout: '2026-01-01', cost: -5 }).success, false);
  assert.equal(auditInput.safeParse({ propertyType: 'Private Room', rules: 'short' }).success, false);
});
test('readiness treats unknown as zero and makes critical gaps visible', () => {
  assert.equal(assessment({}).score, 0);
  const answered = Object.fromEntries(questions.map(([id]) => [id, 'Not applicable']));
  assert.equal(assessment(answered as never).score, null);
  const partial = assessment({ safety: 'Confirmed', emergency: 'Partial', staff: 'Unknown' });
  assert.equal(partial.verified, 7.5);
  assert.ok(partial.findings.some(([id, , , priority]) => id === 'staff' && priority === 'critical'));
});
test('audit and templates use property facts with placeholders for missing information', () => {
  const issues = auditText(
    'No pets. Pets are allowed. Strip all beds. A fine applies.',
    'Checkout instructions',
  );
  assert.ok(issues.some((item) => item.reason.includes('inconsistent')));
  assert.ok(issues.some((item) => item.reason.includes('time')));
  const property = { ...newProfile(), name: 'River House', arrival: 'Checkout by 10:00' };
  assert.match(documentText(property, 'Checkout instructions'), /Checkout by 10:00/);
  assert.match(documentText(property, 'Emergency information sheet'), /\[Confirm verified emergency/);
  assert.match(
    guestMessage(property, 'Checkout reminder', 'Formal', '', '', 'Español'),
    /Estimado huésped/,
  );
  assert.ok(airbnbReferences.every((source) => new URL(source.url).hostname === 'www.airbnb.com'));
});
test('financial formulas use provided amounts and reject invalid denominators and percentages', () => {
  assert.equal(calculate('Cancellation loss', [200, 50, 30]), 120);
  assert.equal(calculate('Refund exposure', [100, 25, 5]), 30);
  assert.equal(calculate('Damage recovery shortfall', [25, 100]), 0);
  assert.equal(calculate('Unexpected expenses', [50, 10]), 40);
  assert.equal(calculate('Booking profitability', [50, 90, 10]), -50);
  assert.equal(calculate('Break-even occupancy', [1000, 50, 25]), 80);
  assert.equal(calculate('Cost per stay', [1000, 5]), 200);
  assert.throws(() => calculate('Break-even occupancy', [1000, 50, 0]));
  assert.throws(() => calculate('Refund exposure', [100, 110, 5]));
  assert.throws(() => calculate('Cost per stay', [50, 1.5]));
});
test('currencies use their precision and tiny floating-point losses display as zero', () => {
  assert.equal(money(calculate('Booking profitability', [0.3, 0.1, 0.2]), 'USD'), money(0, 'USD'));
  assert.match(money(11.6, 'JPY'), /12/);
  assert.match(money(1.1234, 'KWD'), /123/);
});
test('workspace imports validate currency, ownership links and IDs', () => {
  const property = { ...newProfile(), name: 'River House' };
  assert.ok(workspaceSchema.safeParse({ ...emptyWorkspace, profiles: [property] }).success);
  assert.ok(!workspaceSchema.safeParse({ ...emptyWorkspace, profiles: [property, property] }).success);
  assert.ok(
    !workspaceSchema.safeParse({ ...emptyWorkspace, profiles: [{ ...property, currency: 'ZZZ' }] })
      .success,
  );
  assert.ok(
    !workspaceSchema.safeParse({
      ...emptyWorkspace,
      reports: [
        {
          id: randomUUID(),
          propertyId: property.id,
          title: 'Report',
          date: new Date().toISOString(),
          module: 'documents',
          text: '',
        },
      ],
    }).success,
  );
});
test('AI validates schema, provider completion and verbatim quotes', async (t) => {
  const previous = process.env.OPENAI_API_KEY;
  const input = {
    requestId: randomUUID(),
    kind: 'audit' as const,
    text: 'Checkout begins at noon.',
    context: 'Checkout',
    language: 'English',
  };
  try {
    delete process.env.OPENAI_API_KEY;
    await assert.rejects(generate(input), /not configured/);
    process.env.OPENAI_API_KEY = 'fixture';
    const audit = {
      summary: 'Review',
      findings: [
        {
          quote: 'at noon',
          priority: 'low',
          concern: 'Check timing',
          correction: 'Confirm timing',
          replacement: 'Checkout by noon.',
        },
      ],
      rewrittenRules: 'Checkout by noon.',
      checkoutMessage: 'Good morning.',
      cleanerChecklist: ['Check supplies'],
    };
    const completion = (report: unknown, finish = 'stop') =>
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: finish, message: { content: JSON.stringify(report) } }],
        }),
      );
    const transport = t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
      assert.equal(JSON.parse(String(init.body)).max_completion_tokens, 2400);
      return completion(audit);
    });
    assert.match(await generate(input), /at noon/);
    transport.mock.mockImplementation(async () =>
      completion({ ...audit, findings: [{ ...audit.findings[0], quote: 'invented' }] }),
    );
    await assert.rejects(generate(input), /quoted passage/);
    transport.mock.mockImplementation(async () => completion({ ...audit, unexpected: true }));
    await assert.rejects(generate(input));
    transport.mock.mockImplementation(async () => completion(audit, 'length'));
    await assert.rejects(generate(input));
  } finally {
    if (previous) process.env.OPENAI_API_KEY = previous;
    else delete process.env.OPENAI_API_KEY;
  }
});
test('stored replay data encrypts and rejects tampering', () => {
  process.env.SESSION_SECRET = 'at least thirty two test characters for keys';
  const ciphertext = seal('private generated draft');
  assert.ok(!ciphertext.includes('private'));
  assert.equal(unseal(ciphertext), 'private generated draft');
  const buffer = Buffer.from(ciphertext, 'base64url');
  buffer[15] ^= 1;
  assert.throws(() => unseal(buffer.toString('base64url')));
});
