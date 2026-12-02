import { expect, test } from '@playwright/test';
import { mockMarketplace } from './support/mock-marketplace';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test('liquid navigation follows the expanded tab: ' + reducedMotion, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion });
    await mockMarketplace(page, 'buyer');
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Primary' });
    const indicator = nav.locator('.site-tabbar__indicator');
    const liquid = indicator.locator('.site-tabbar__liquid');
    await expect(liquid).toBeVisible();
    const profile = nav.getByRole('link', { name: 'Profile' });
    const previousWidth = (await profile.boundingBox())!.width;
    await expect(nav.getByRole('link')).toHaveCount(5);
    const observed = await profile.evaluate(anchor => {
      const track = anchor.closest('.site-tabbar__tabs')!;
      const shape = track.querySelector('.site-tabbar__liquid')!;
      return new Promise<number>(resolve => {
        const observer = new MutationObserver(() => {
          observer.disconnect();
          resolve(shape.getAnimations().length);
        });
        observer.observe(track, { attributes: true, attributeFilter: ['style'] });
        anchor.click();
      });
    });
    await expect(page).toHaveURL(/\/profile$/);
    expect(observed).toBe(reducedMotion === 'reduce' ? 0 : 1);
    await expect.poll(() => liquid.evaluate(el => el.getAnimations().length)).toBe(0);
    expect((await profile.boundingBox())!.width).toBeGreaterThan(previousWidth);
    await expect.poll(() => indicator.evaluate(el => {
      const a = el.parentElement!.querySelector('[aria-current="page"]')!.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return Math.abs(a.x - b.x) < 1 && Math.abs(a.width - b.width) < 1;
    })).toBe(true);
  });
}

