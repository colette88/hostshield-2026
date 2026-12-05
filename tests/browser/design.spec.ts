import { expect, test, type Page } from '@playwright/test';
import { modules } from '../../src/lib/workspace';

async function expectFit(page: Page, width: number, section = 'page') {
  const layout = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    overflow: Array.from(document.querySelectorAll('main *'))
      .filter(
        (element) =>
          element.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5,
      )
      .slice(0, 8)
      .map(
        (element) =>
          element.tagName +
          ':' +
          element.className +
          ' ' +
          element.textContent?.trim().slice(0, 90),
      ),
  }));
  expect(layout.width, section + ' overflow: ' + layout.overflow.join(', ')).toBeLessThanOrEqual(
    width,
  );
}

for (const [size, width, height] of [
  ['desktop', 1440, 1000],
  ['laptop', 1280, 800],
  ['tablet', 768, 1024],
  ['mobile', 390, 844],
  ['narrow-mobile', 320, 720],
] as const) {
  test(`visual review ${size}: landing, all modules and report layout`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const capture = (name: string, fullPage = false) =>
      page.screenshot({ path: info.outputPath(`hostshield-${size}-${name}.png`), fullPage });
    await expect(page.getByRole('heading', { name: /Protect your property/ })).toBeVisible();
    const tools = page.getByRole('region', { name: 'Seven tools. One property workspace.' });
    await expect(tools.getByRole('link')).toHaveCount(7);
    await expect(page.getByText('$19.99', { exact: true })).toBeVisible();
    await expectFit(page, width);
    if (size === 'desktop' || size === 'mobile') await capture('landing', true);
    await page.getByRole('link', { name: 'Explore the free demo' }).click();
    const nav = page.getByRole('navigation', { name: 'Workspace tools' });
    const current = page.getByRole('region', { name: 'Current tool' });
    await expect(current.getByRole('heading', { name: 'Overview' })).toBeVisible();
    if (size === 'desktop' || size === 'mobile') {
      await page.mouse.move(0, 0);
      await capture('overview');
    }
    for (const [, title] of modules) {
      const button = nav.getByRole('button', { name: title, exact: true });
      await button.click();
      await expect(button).toHaveAttribute('aria-current', 'page');
      await expect(current.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expectFit(page, width, title);
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await nav.getByRole('button', { name: 'Document studio', exact: true }).click();
    await page.getByRole('button', { name: 'Review document' }).click();
    const report = page.getByRole('heading', { name: 'Review and export' });
    await expect(report).toBeVisible();
    await expectFit(page, width);
    if (size === 'desktop' || size === 'mobile') {
      await page.locator('.hs-report-editor').screenshot({
        path: info.outputPath(`hostshield-${size}-report.png`),
      });
    }
  });
}
