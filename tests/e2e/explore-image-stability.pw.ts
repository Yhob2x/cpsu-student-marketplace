import { test, expect } from '@playwright/test';
import { mockMarketplace } from './support/mock-marketplace';

const photoBytes = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=',
  'base64',
);

test('Explore sort buttons stay equal and the active sort follows the URL', async ({ page }) => {
  await mockMarketplace(page);
  await page.goto('/explore?type=physical_product');
  const sort = page.getByRole('group', { name: 'Sort listings by' });
  const buttons = sort.getByRole('button');
  await expect(buttons).toHaveCount(3);
  await expect(buttons.first()).toHaveAttribute('aria-pressed', 'true');

  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    if (width < 760) await expect(page.getByRole('button', { name: 'Filters, 1 active' })).toBeVisible();
    const sizes = await buttons.evaluateAll(elements => elements.map(element => {
      const box = element.getBoundingClientRect();
      return { width: box.width, height: box.height, top: box.top };
    }));
    for (const size of sizes) {
      expect(Math.abs(size.width - sizes[0].width)).toBeLessThan(1);
      expect(size.height).toBeGreaterThanOrEqual(44);
      expect(size.top).toBe(sizes[0].top);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }

  const highest = sort.getByRole('button', { name: 'Highest price' });
  await highest.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/sort=price_desc/);
  await expect(page).toHaveURL(/type=physical_product/);
  await expect(highest).toHaveAttribute('aria-pressed', 'true');
  await expect(highest).toBeFocused();
});

test('Explore keeps an existing listing photo mounted when sorting refreshes results', async ({ page }) => {
  await mockMarketplace(page);
  let photoRequests = 0;
  await page.route('**/api/v1/media/777?size=thumb', async route => {
    photoRequests++;
    await route.fulfill({
      status: 200, contentType: 'image/png', body: photoBytes,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  });
  await page.route('**/api/v1/listings**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname !== '/api/v1/listings') return route.fallback();
    // Make the refresh visible, so the test catches a temporary photo unmount.
    if (url.searchParams.has('sort')) await new Promise(resolve => setTimeout(resolve, 400));
    await route.fulfill({ json: {
      items: [{
        id: 91, type: 'physical_product', title: 'Synthetic calculus textbook',
        description: 'Synthetic test listing', price: 250, priceBasis: 'per item',
        availability: 'available', condition: 'good',
        category: { name: 'Books' },
        campus: { code: 'MAIN', name: 'CPSU Main Campus' },
        seller: { id: 30, storeName: 'Synthetic Campus Books', avatarUrl: null },
        images: ['/api/v1/media/777'],
      }], total: 1, page: 1, pageSize: 20,
    } });
  });

  await page.goto('/explore');
  const photo = page.locator('.explore-results .product-photo img').first();
  await expect(photo).toBeVisible();
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photoRequests).toBe(1);
  const originalPhoto = await photo.elementHandle();

  await page.getByRole('button', { name: 'Lowest price' }).click();
  await expect(page.locator('.explore-results-count')).toHaveText('Updating listings…');
  expect(await originalPhoto!.evaluate(element => element.isConnected)).toBe(true);
  await expect(page.locator('.explore-results-count')).toHaveText('1 listing');
  expect(await originalPhoto!.evaluate(element => element.isConnected)).toBe(true);
  expect(photoRequests).toBe(1);
});
