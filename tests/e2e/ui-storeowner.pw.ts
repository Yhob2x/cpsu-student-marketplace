import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockMarketplace, syntheticListing } from './support/mock-marketplace';

test('seller can renew an expired product from My Store', async ({ page }) => {
  const state = await mockMarketplace(page, 'seller');
  const listing = { ...syntheticListing, media: [], availabilityState: 'available', expired: true, expiresAt: '2026-11-30T04:00:00Z' };
  state.drafts.push(listing);
  await page.route('**/api/v1/seller/listings/91/renew', async route => {
    expect(route.request().method()).toBe('POST');
    listing.expired = false;
    listing.expiresAt = '2026-12-30T04:00:00Z';
    await route.fulfill({ json: { id: listing.id, expired: false, expiresAt: listing.expiresAt } });
  });

  await page.goto('/dashboard');
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: listing.title }) });
  await expect(card.getByText('Expired', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: `Renew ${listing.title} for 30 days` }).click();
  await expect(page.getByText('Product listing renewed for 30 days.')).toBeVisible();
  await expect(card.getByText('published', { exact: true })).toBeVisible();
  await expect(card.locator('time')).toHaveAttribute('datetime', listing.expiresAt);
});

test('seller can confirm or cancel permanent product deletion', async ({ page }) => {
  const state = await mockMarketplace(page, 'seller');
  const listing = { ...syntheticListing, media: [], availabilityState: 'available' };
  state.drafts.push(listing);
  let deletions = 0;
  await page.route('**/api/v1/seller/listings/91', async route => {
    expect(route.request().method()).toBe('DELETE');
    deletions++;
    state.drafts.length = 0;
    await route.fulfill({ status: 204 });
  });

  await page.goto('/dashboard');
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: listing.title }) });
  const deleteProduct = card.getByRole('button', { name: 'Delete product' });

  page.once('dialog', async dialog => {
    expect(dialog.message()).toContain(listing.title);
    expect(dialog.message()).toContain('Google Drive');
    await dialog.dismiss();
  });
  await deleteProduct.click();
  await expect(card).toBeVisible();
  expect(deletions).toBe(0);

  page.once('dialog', dialog => dialog.accept());
  await deleteProduct.click();
  await expect(card).toHaveCount(0);
  expect(deletions).toBe(1);
});

for (const width of [320, 360, 768, 1280]) {
  test('owner dashboard type scale and touch actions at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    const state = await mockMarketplace(page, 'seller');
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto('/dashboard');
    const actions = page.locator('.store-dashboard-actions');
    await expect(actions).toBeVisible();
    const listing = actions.getByRole('button', { name: 'New listing' });
    const publicStore = actions.getByRole('link', { name: 'View public store' });
    const settings = actions.getByRole('link', { name: 'Store settings' });

    for (const action of [listing, publicStore, settings]) {
      await expect(action).toBeVisible();
      const measurements = await action.evaluate(el => {
        const box = el.getBoundingClientRect(), style = getComputedStyle(el);
        return { width: box.width, height: box.height, size: parseFloat(style.fontSize) };
      });
      expect(measurements.width, 'action width').toBeGreaterThanOrEqual(44);
      expect(measurements.height, 'action height').toBeGreaterThanOrEqual(44);
      expect(measurements.size, 'action text must be at least 14px').toBeGreaterThanOrEqual(14);
    }

    expect(await page.evaluate(() => Math.max(
      document.documentElement.scrollWidth, document.body.scrollWidth,
    ) - innerWidth)).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map(v => ({ id: v.id, selectors: v.nodes.map(n => n.target) }))).toEqual([]);

    const composer = page.locator('.listing-composer').first();
    await expect(composer).toBeHidden();
    await listing.click();
    await expect(listing).toHaveAttribute('aria-expanded', 'true');
    await expect(composer).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save draft' })).toBeVisible();
    await composer.getByRole('textbox', { name: 'Title' }).fill('Used campus textbook');
    await page.getByRole('button', { name: 'Close listing form' }).click();
    await expect(composer).toBeHidden();
    await expect(listing).toBeFocused();
    await listing.click();
    await expect(composer.getByRole('textbox', { name: 'Title' })).toHaveValue('Used campus textbook');
    expect(errors).toEqual([]);
    expect(state.unknownWrites).toEqual([]);
  });
}
