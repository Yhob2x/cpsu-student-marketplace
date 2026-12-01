import { expect, test } from '@playwright/test';
import { mockMarketplace } from './support/mock-marketplace';

test('store settings align on desktop and fit on mobile with a photo preview', async ({ page }, testInfo) => {
  const desktop = testInfo.project.name === 'desktop-chrome';
  const width = desktop ? 1280 : 320;
  await page.setViewportSize({ width, height: 850 });
  await mockMarketplace(page, 'seller');
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGNUrA5iwAaYsIoOWgkAvusA/pt0RygAAAAASUVORK5CYII=';
  await page.route('**/api/v1/seller/store', route => route.fulfill({ json: {
    id: 30,
    storeName: 'Campus Books',
    description: 'Books and supplies for students.',
    avatarUrl: `data:image/png;base64,${png}`,
  } }));
  await page.goto('/profile#store-profile');

  const settings = page.locator('#store-profile');
  const details = settings.getByRole('region', { name: 'Store details' });
  const photo = settings.getByRole('region', { name: 'Store profile picture' });
  const nameInput = details.getByRole('textbox', { name: 'Store name' });
  const fileInput = photo.getByLabel('Choose profile picture');
  await expect(nameInput).toHaveValue('Campus Books');
  await expect(fileInput).toBeVisible();
  await fileInput.setInputFiles({ name: 'new-store-photo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(photo.getByText('Selected photo preview')).toBeVisible();
  await photo.getByText('Selected photo preview').scrollIntoViewIfNeeded();
  await expect.poll(() => photo.locator('img').evaluateAll(images =>
    images.map(img => (img as HTMLImageElement).naturalWidth),
  )).toEqual([8, 8]);

  for (const viewport of desktop ? [width, 900] : [width, 768]) {
    await page.setViewportSize({ width: viewport, height: 850 });
    if (desktop) {
      const name = (await nameInput.boundingBox())!;
      const file = (await fileInput.boundingBox())!;
      const save = (await details.getByRole('button', { name: 'Save store details' }).boundingBox())!;
      const upload = (await photo.getByRole('button', { name: 'Replace profile picture' }).boundingBox())!;
      expect(name.y, `field position at ${viewport}px`).toBeCloseTo(file.y, 0);
      expect(name.height, `field height at ${viewport}px`).toBeCloseTo(file.height, 0);
      expect(save.y, `action position at ${viewport}px`).toBeCloseTo(upload.y, 0);
    } else {
      const first = (await details.boundingBox())!;
      const second = (await photo.boundingBox())!;
      expect(second.x).toBe(first.x);
      expect(second.y).toBeGreaterThan(first.y + first.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport);
  }
  await expect(settings.getByRole('link', { name: 'View public store' })).toHaveAttribute('href', '/stores/30');
  await expect(settings.getByRole('link')).toHaveCount(1);
});
