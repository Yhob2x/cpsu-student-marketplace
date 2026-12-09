import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { mockMarketplace } from './support/mock-marketplace';

const body = [
  '# What you can list', 'Student-made goods.',
  '# Buying', '1. Message the seller.', '2. Click Request item.', 'To stop, cancel the transaction.',
  '# Troubleshooting', 'You are offline: Reconnect, then click Retry.',
].join('\n');

test('guidelines show one topic at a time with linkable navigation', async ({ page }) => {
  await mockMarketplace(page, 'guest');
  await page.route('**/api/v1/guidelines', route => route.fulfill({ json: { body, publishedAt: null } }));
  await page.goto('/guidelines');

  const topics = page.getByRole('navigation', { name: 'Guideline topics' });
  await expect(page.getByText('Topic 1 of 3')).toBeVisible();
  await expect(topics.getByRole('link', { name: /What you can list/ })).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('heading', { level: 2, name: 'Buying' })).toHaveCount(0);

  await topics.getByRole('link', { name: /Buying/ }).click();
  await expect(page).toHaveURL(/#guideline-2$/);
  await expect(page.getByRole('heading', { level: 2, name: 'What you can list' })).toHaveCount(0);
  await expect(page.locator('.guidelines-steps li')).toHaveText(['Message the seller.', 'Click Request item.']);

  await page.getByRole('link', { name: /Next.*Troubleshooting/ }).click();
  await expect(page.locator('.guidelines-labelled strong')).toHaveText('You are offline');
  await page.goBack();
  await expect(page.getByText('Topic 2 of 3')).toBeVisible();

  await page.goto('/guidelines#guideline-3');
  await expect(page.getByRole('heading', { level: 2, name: 'Troubleshooting' })).toBeVisible();
  const axe = await new AxeBuilder({ page }).include('.guidelines-page').analyze();
  expect(axe.violations.map(v => v.id)).toEqual([]);
});

test('students do not see the edit guidelines shortcut', async ({ page }) => {
  await mockMarketplace(page, 'buyer');
  await page.goto('/guidelines');
  await expect(page.getByRole('heading', { level: 1, name: 'Marketplace guidelines' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit guidelines' })).toHaveCount(0);
});

test('university admin opens the guideline editor from the guidelines page', async ({ page }) => {
  await mockMarketplace(page, 'admin');
  await page.goto('/guidelines');
  await page.getByRole('link', { name: 'Edit guidelines' }).click();
  await expect(page).toHaveURL(/\/admin\?section=content#guidelines-editor$/);
  await expect(page.getByRole('textbox', { name: 'Draft text' })).toBeVisible();
  await expect(page.locator('#guideline-editor-title')).toBeInViewport();
  await expect(page.locator('#guideline-editor-title')).toBeFocused();
});
