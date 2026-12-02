import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockMarketplace, syntheticListing } from './support/mock-marketplace';

test('seller can open store connections from the whole stats tile', async ({ page }) => {
  await mockMarketplace(page, 'seller');
  await page.route('**/api/v1/store-follows/mine?*', route => route.fulfill({
    json: { followerCount: 1, followingCount: 1, total: 1, page: 1, pageSize: 10, items: [] },
  }));
  await page.goto('/dashboard');

  const labels = [
    { button: 'Followers 1', label: 'Followers' },
    { button: 'Following 1', label: 'Following' },
  ];
  for (const { button, label } of labels) {
    const tile = page.getByRole('button', { name: button });
    const text = tile.getByText(label, { exact: true });
    await expect(text).toBeVisible();
    const before = await tile.boundingBox();
    expect(before?.height).toBeGreaterThanOrEqual(44);
    if (await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)) {
      await tile.hover();
      expect(await tile.boundingBox()).toEqual(before);
    }

    await text.click();
    const dialog = page.getByRole('dialog', { name: 'Store connections' });
    await expect(dialog.getByRole('tab', { name: new RegExp(label), selected: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tile).toBeFocused();
  }
});

test('seller can renew an expired product from My Store', async ({ page }) => {
  const state = await mockMarketplace(page, 'seller');
  const listing = { ...syntheticListing, media: [], availabilityState: 'available', expired: true, expiresAt: '2026-11-30T04:00:00Z' };
  const service = { ...listing, id: 92, title: 'Campus photography', type: 'service', expired: false, expiresAt: null };
  state.drafts.push(listing, service);
  await page.route('**/api/v1/seller/listings/91/renew', async route => {
    expect(route.request().method()).toBe('POST');
    listing.expired = false;
    listing.expiresAt = '2026-12-30T04:00:00Z';
    await route.fulfill({ json: { id: listing.id, expired: false, expiresAt: listing.expiresAt } });
  });

  await page.goto('/dashboard');
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: listing.title }) });
  await expect(card.getByText('Expired', { exact: true })).toBeVisible();
  const renew = card.getByRole('button', { name: `Renew ${listing.title} for 30 days` });
  await expect(renew).toHaveText('Renew');
  await renew.click();
  await expect(page.getByText('Product listing renewed for 30 days.')).toBeVisible();
  await expect(card.getByText('published', { exact: true })).toBeVisible();
  await expect(card.locator('time')).toHaveAttribute('datetime', listing.expiresAt);
  const footer = card.locator('.store-listing-actions');
  const deleteProduct = footer.getByRole('button', { name: 'Delete product' });
  const availability = footer.getByRole('combobox');
  expect((await deleteProduct.boundingBox())?.y).toBe((await availability.boundingBox())?.y);
  expect((await renew.boundingBox())?.height).toBe(44);

  const serviceCard = page.getByRole('article').filter({ has: page.getByRole('heading', { name: service.title }) });
  await expect(serviceCard.getByRole('button', { name: /^Renew/ })).toHaveCount(0);
  if (page.viewportSize()!.width >= 1024) {
    expect((await footer.boundingBox())?.y).toBe((await serviceCard.locator('.store-listing-actions').boundingBox())?.y);
  }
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

  const confirmation = page.getByRole('alertdialog', { name: 'Delete product?' });
  await deleteProduct.click();
  await expect(confirmation.getByText(listing.title, { exact: true })).toBeVisible();
  await expect(confirmation.getByText('Its photos will be permanently deleted. Your conversations and review history will be kept.')).toBeVisible();
  await expect(confirmation.getByRole('button', { name: 'Keep product' })).toBeFocused();
  const accessibility = await new AxeBuilder({ page }).include('.store-confirmation')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(accessibility.violations.map(violation => violation.id)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(confirmation).toBeHidden();
  await expect(deleteProduct).toBeFocused();
  await expect(card).toBeVisible();
  expect(deletions).toBe(0);

  await deleteProduct.click();
  await confirmation.getByRole('button', { name: 'Delete product' }).click();
  await expect(card).toHaveCount(0);
  expect(deletions).toBe(1);
});

test('seller can cancel or confirm marking a listing as sold', async ({ page }) => {
  const state = await mockMarketplace(page, 'seller');
  const listing = { ...syntheticListing, media: [], availabilityState: 'available' };
  state.drafts.push(listing);
  await page.route('**/api/v1/seller/listings/91/availability', async route => {
    expect(route.request().method()).toBe('PATCH');
    expect(route.request().postDataJSON()).toEqual({ availability: 'sold' });
    listing.availabilityState = 'sold';
    await route.fulfill({ json: listing });
  });

  await page.goto('/dashboard');
  const availability = page.getByRole('combobox', { name: `Availability for ${listing.title}` });
  const confirmation = page.getByRole('alertdialog', { name: 'Mark this listing as sold?' });
  await availability.selectOption('sold');
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(availability).toHaveValue('available');
  await availability.selectOption('sold');
  await confirmation.getByRole('button', { name: 'Mark as sold' }).click();
  await expect(page.getByRole('button', { name: `Sell ${listing.title} again` })).toBeVisible();
});

test('seller can keep editing or discard unsaved changes', async ({ page }) => {
  const state = await mockMarketplace(page, 'seller');
  const listing = { ...syntheticListing, categoryId: 1, media: [], availabilityState: 'available' };
  state.drafts.push(listing);

  await page.goto('/dashboard');
  await page.getByRole('button', { name: `Edit ${listing.title}` }).click();
  const editor = page.locator('.store-edit-form');
  const title = editor.getByRole('textbox', { name: 'Title' });
  const cancel = editor.getByRole('button', { name: 'Cancel' });
  const confirmation = page.getByRole('alertdialog', { name: 'Discard changes?' });
  await title.fill('An unsaved listing title');
  await cancel.click();
  await confirmation.getByRole('button', { name: 'Keep editing' }).click();
  await expect(title).toHaveValue('An unsaved listing title');
  await cancel.click();
  await confirmation.getByRole('button', { name: 'Discard changes' }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('heading', { name: listing.title })).toBeVisible();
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
