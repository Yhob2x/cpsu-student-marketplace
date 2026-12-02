import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockMarketplace } from './support/mock-marketplace';

const manifest = JSON.parse(readFileSync(new URL('../../public/build/manifest.json', import.meta.url), 'utf8'));
const exploreChunk = `/build/${manifest['resources/js/pages/explore.tsx'].file}`;
const adminChunk = `/build/${manifest['resources/js/pages/admin/index.tsx'].file}`;
const inboxChunk = `/build/${manifest['resources/js/pages/inquiries/index.tsx'].file}`;

test('Explore loads its own route without downloading unrelated routes', async ({ page }) => {
  await mockMarketplace(page);
  const requests: string[] = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  const shell = await page.goto('/explore');
  await expect(page.getByRole('region', { name: 'Explore listing results' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  expect(requests.filter(path => path === exploreChunk)).toHaveLength(1);
  expect(requests).not.toContain(adminChunk);
  expect(requests).not.toContain(inboxChunk);
  expect(await shell?.text()).toMatch(/rel="modulepreload" href="[^"]+\/explore-[^"]+\.js"/);
});

test('Explore fits phone, tablet and desktop viewports', async ({ page }) => {
  await mockMarketplace(page);
  await page.goto('/explore');
  await expect(page.getByRole('region', { name: 'Explore listing results' })).toBeVisible();

  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, `page overflow at ${width}px`).toBeLessThanOrEqual(0);
  }
});

test('Explore requests its first results without the filter debounce', async ({ page }) => {
  await mockMarketplace(page);
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  let requested = false;
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/v1/listings') requested = true;
  });
  await page.goto('/explore');
  await expect(page.getByRole('status', { name: 'Loading listing results' })).toBeVisible();
  await page.clock.runFor(50);
  await expect.poll(() => requested).toBe(true);
});

test('Explore renders while the web font stylesheet is pending', async ({ page }) => {
  await mockMarketplace(page);
  let releaseFonts!: () => void;
  const pendingFonts = new Promise<void>(resolve => { releaseFonts = resolve; });
  let requested = false;
  await page.route('https://fonts.googleapis.com/css2?**', async route => {
    requested = true;
    await pendingFonts;
    await route.fulfill({ contentType: 'text/css', body: '' });
  });

  try {
    await page.goto('/explore', { waitUntil: 'commit' });
    await expect.poll(() => requested).toBe(true);
    await expect(page.getByRole('region', { name: 'Explore listing results' })).toBeVisible();
  } finally {
    releaseFonts();
  }
});
