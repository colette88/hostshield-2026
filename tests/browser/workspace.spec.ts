import { expect, test } from '@playwright/test';

test('all seven demo tools connect on mobile and print without chrome', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (/\/api\/(access|generate)(?:[/?]|$)/.test(request.url()))
      privateRequests.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Protect your property/ })).toBeVisible();
  await page.getByRole('link', { name: 'Explore the free demo' }).click();
  const nav = page.getByRole('navigation', { name: 'Workspace tools' });
  const go = (name: string) => nav.getByRole('button', { name, exact: true }).click();
  await go('Risk & readiness');
  await expect(page.getByText('Critical actions remain open', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Emergency information sheet', exact: true }).click();
  await expect(page.getByLabel('Document template')).toHaveValue('Emergency information sheet');
  await page.getByRole('button', { name: 'Review document' }).click();
  await expect(page.getByLabel('Report content')).toHaveValue(/Confirm verified emergency/);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.hs-print')).toBeVisible();
  await expect(nav).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await go('Policy & listing audit');
  await page.getByRole('button', { name: 'Review wording' }).click();
  await expect(page.getByLabel('Report content')).toHaveValue(/Cleaner turnover checklist/);
  await page.getByRole('button', { name: 'Open cleaner checklist' }).click();
  await page.getByRole('button', { name: 'Create checklist' }).click();
  await page.getByRole('checkbox', { name: 'Complete task 1' }).check();
  await page.getByRole('button', { name: 'Save checklist' }).click();
  await expect(page.getByText('Sample saved for this demo visit.')).toBeVisible();
  await go('Incidents & disputes');
  await page.getByRole('button', { name: 'Prepare incident report' }).click();
  await expect(page.getByLabel('Report content')).toHaveValue(/185\.50/);
  await page.getByRole('button', { name: 'Draft reimbursement communication' }).click();
  await expect(page.getByLabel('Verified details')).toHaveValue(/Table repair/);
  await page.getByRole('button', { name: 'Prepare message' }).click();
  await expect(page.getByLabel('Report content')).toHaveValue(/Table repair/);
  await go('Incidents & disputes');
  await page.getByRole('button', { name: 'Calculate recovery shortfall' }).click();
  await page.getByRole('button', { name: 'Calculate', exact: true }).click();
  await expect(page.getByText(/CAD.*185\.50/).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  expect(privateRequests).toEqual([]);
});
test('paid workspace UI creates, exports, deletes and restores a local property', async ({
  page,
}, info) => {
  await page.route('**/api/access', (route) =>
    route.fulfill({
      json: {
        signedIn: true,
        active: true,
        remaining: 20,
        workspaceId: 'user_browser_fixture',
        aiEnabled: false,
      },
    }),
  );
  await page.goto('/workspace');
  await page.getByRole('button', { name: 'Create a property', exact: true }).click();
  await page.getByLabel('Property name').fill('Harbour Lodge');
  await page.getByLabel('Country', { exact: true }).fill('Peru');
  await page.getByLabel('Currency code').fill('PEN');
  await page.getByRole('button', { name: 'Save property' }).click();
  await expect(page.getByRole('heading', { name: 'Harbour Lodge' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Harbour Lodge' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Workspace tools' });
  await nav.getByRole('button', { name: 'Document studio', exact: true }).click();
  await page.getByRole('button', { name: 'Review document' }).click();
  await page.getByLabel('Report content').fill('Welcome to Harbour Lodge. Check-in begins at 3 pm.');
  await page.getByRole('button', { name: 'Save report' }).click();
  await expect(page.getByRole('status')).toContainText('Report saved.');
  const [report] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download text' }).click(),
  ]);
  expect(report.suggestedFilename()).toBe('hostshield-report.txt');
  await nav.getByRole('button', { name: 'Saved work', exact: true }).click();
  await expect(page.getByText('Welcome guide', { exact: true })).toBeVisible();
  await nav.getByRole('button', { name: 'Properties', exact: true }).click();
  await page.getByRole('button', { name: 'Edit property', exact: true }).click();
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: info.outputPath('hostshield-desktop-paid-properties.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(page.getByRole('group', { name: 'Operations and procedures' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export workspace' }).click(),
  ]);
  expect(file.suggestedFilename()).toBe('hostshield-workspace.json');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete local workspace' }).click();
  await expect(page.getByText('Local workspace deleted.')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles((await file.path())!);
  await expect(page.getByRole('heading', { name: 'Harbour Lodge' })).toBeVisible();
  await page.goto('/demo');
  await expect(page.getByRole('heading', { name: 'Juniper House' })).toBeVisible();
  await expect(page.getByText('Harbour Lodge')).toHaveCount(0);
});
test('anonymous visitor sees restoration and public privacy, never paid tools', async ({
  page,
}) => {
  await page.goto('/workspace');
  await expect(page.getByRole('link', { name: 'Sign in with Whop' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Workspace tools' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Privacy', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Privacy and product terms' })).toBeVisible();
});

test('a long report produces a multipage PDF in the browser', async ({ page }) => {
  await page.goto('/demo?tool=documents');
  await page.getByRole('button', { name: 'Review document' }).click();
  const content = Array.from(
    { length: 120 },
    (_, i) => `Operating instruction ${i + 1} · Record checks and assigned responsibilities.`,
  ).join('\n\n');
  await page.getByLabel('Report content').fill(content);
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
});

test('workspace relocks on expiry without another user action', async ({ page }) => {
  await page.clock.install();
  const end = Date.now() + 15000;
  await page.route('**/api/access', async (route) => {
    const now = await page.evaluate(() => Date.now());
    await route.fulfill({
      json: {
        signedIn: true,
        active: now < end,
        remaining: 19,
        workspaceId: 'user_expiry_fixture',
        expiresAt: new Date(end).toISOString(),
      },
    });
  });
  await page.goto('/workspace');
  await expect(page.getByText('19 AI credits remaining')).toBeVisible();
  await expect(page.getByText(/Access ends/)).toBeVisible();
  await page.clock.fastForward(16000);
  await expect(page.getByText(/A valid 12-month HostShield Pro pass is required/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Workspace tools' })).toHaveCount(0);
});
