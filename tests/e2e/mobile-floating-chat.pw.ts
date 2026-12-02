import { expect, test } from '@playwright/test';

import { mockMarketplace } from './support/mock-marketplace';

test('phone navigation floats near the bottom and keeps its controls above the safe area', async ({ page }) => {
  await mockMarketplace(page, 'buyer');
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const nav = page.locator('.site-tabbar');
    await expect(nav).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

    for (const inset of [0, 34, 100]) {
      await page.evaluate(value => document.documentElement.style.setProperty('--phone-safe-bottom', `${value}px`), inset);
      const area = await nav.boundingBox();
      const gap = 844 - (area!.y + area!.height);
      expect(gap).toBeGreaterThanOrEqual(8);
      expect(gap).toBeLessThanOrEqual(Math.max(8, inset));
      expect(area!.x).toBeGreaterThanOrEqual(8);
      expect(width - (area!.x + area!.width)).toBeGreaterThanOrEqual(8);
      expect(area!.height).toBeLessThanOrEqual(68);
      for (const link of await nav.getByRole('link').all()) {
        const target = await link.boundingBox();
        expect(target!.height).toBeGreaterThanOrEqual(44);
        expect(target!.width).toBeGreaterThanOrEqual(44);
        expect(target!.y + target!.height).toBeLessThanOrEqual(844 - inset);
      }
      const chat = await page.locator('.floating-chat').boundingBox();
      const clearance = area!.y - (chat!.y + chat!.height);
      expect(clearance).toBeGreaterThanOrEqual(8);
      expect(clearance).toBeLessThanOrEqual(16);
    }
  }
});

test('Chat floats above mobile navigation without covering the tab targets', async ({ page }) => {
  for (const width of [320, 360, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const chat = page.locator('.floating-chat');
    const nav = page.locator('.tabbar');
    await expect(chat).toBeVisible();
    await expect(nav).toBeVisible();

    const launcher = await chat.boundingBox();
    const tabs = await nav.boundingBox();
    expect(launcher).toBeTruthy();
    expect(tabs).toBeTruthy();
    expect(launcher!.y + launcher!.height).toBeLessThan(tabs!.y - 4);
    expect(launcher!.width).toBeGreaterThanOrEqual(44);
    expect(launcher!.height).toBeGreaterThanOrEqual(44);
    expect(launcher!.x).toBeGreaterThanOrEqual(0);
    expect(launcher!.x + launcher!.width).toBeLessThanOrEqual(width);

    const navLinks = await nav.locator('a').all();
    for (const link of navLinks) {
      const rect = await link.boundingBox();
      if (!rect) continue;
      const intersectX = Math.min(launcher!.x + launcher!.width, rect.x + rect.width)
        - Math.max(launcher!.x, rect.x);
      const intersectY = Math.min(launcher!.y + launcher!.height, rect.y + rect.height)
        - Math.max(launcher!.y, rect.y);
      expect(intersectX <= 0 || intersectY <= 0).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(false);
  }
});
