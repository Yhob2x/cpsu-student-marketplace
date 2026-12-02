import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

import { mockMarketplace, syntheticListing } from './support/mock-marketplace';

const timestamp = '2026-12-02T04:00:00Z';
const transaction = {
  id: 3, listingId: syntheticListing.id, inquiryThreadId: 17,
  listing: syntheticListing, buyerUserId: 7, sellerUserId: 8, price: 250, currency: 'PHP', createdAt: timestamp,
  status: 'pending', handoff: null, history: [],
  buyerMeetupConfirmedAt: null, sellerMeetupConfirmedAt: null,
  buyerCompletionConfirmedAt: null, sellerCompletionConfirmedAt: null,
};

test('seller can review, accept, and confirm a meetup from the main panel', async ({ page }) => {
  await mockMarketplace(page, 'seller');
  const order = { ...transaction, sellerMeetupConfirmedAt: null as string | null };
  await page.route('**/api/v1/transactions/3', route => route.fulfill({ json: order }));
  await page.route('**/api/v1/transactions/3/decision', async route => {
    expect(route.request().postDataJSON()).toEqual({ action: 'accept' });
    order.status = 'accepted';
    await route.fulfill({ json: order });
  });
  await page.route('**/api/v1/transactions/3/confirm-meetup', async route => {
    expect(route.request().method()).toBe('POST');
    order.sellerMeetupConfirmedAt = timestamp;
    await route.fulfill({ json: order });
  });
  await page.goto('/transactions/3');

  const task = page.getByRole('region', { name: 'Review the request' });
  await expect(task.getByRole('link', { name: 'Chat with buyer' })).toHaveAttribute('href', '/inquiries/17');
  const decline = task.locator('.transaction-close-toggle');
  await expect(decline).toHaveAttribute('aria-expanded', 'false');
  await decline.click();
  await expect(decline).toHaveAttribute('aria-expanded', 'true');
  await expect(task.getByRole('textbox', { name: 'Reason' })).toBeFocused();
  await task.getByRole('button', { name: 'Go back' }).click();
  await expect(decline).toHaveAttribute('aria-expanded', 'false');
  await expect(decline).toBeFocused();
  await task.getByRole('button', { name: 'Accept request' }).click();
  await page.getByRole('region', { name: 'Plan your meetup' }).getByRole('button', { name: 'Confirm meetup' }).click();

  const waiting = page.getByRole('region', { name: 'Waiting for the other student' });
  await expect(waiting.getByText('You: Confirmed')).toBeVisible();
  await expect(waiting.getByText('Buyer: Waiting')).toBeVisible();
  await expect(waiting.getByRole('button', { name: 'Confirm meetup' })).toHaveCount(0);
  await expect(page.locator('[aria-current="step"]')).toContainText('Accepted');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('buyer sees when to confirm an exchange and what remains after confirming', async ({ page }) => {
  await mockMarketplace(page, 'buyer');
  const order = { ...transaction, status: 'for_meetup', buyerCompletionConfirmedAt: null as string | null };
  await page.route('**/api/v1/transactions/3', route => route.fulfill({ json: order }));
  await page.route('**/api/v1/transactions/3/confirm-completion', async route => {
    order.buyerCompletionConfirmedAt = timestamp;
    await route.fulfill({ json: order });
  });
  await page.goto('/transactions/3');

  const task = page.getByRole('region', { name: 'Confirm the exchange' });
  await expect(task.getByText(/after you’ve received the item/)).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).include('.transaction-detail-page')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(accessibility.violations.map(violation => ({ id: violation.id, selectors: violation.nodes.map(node => node.target) }))).toEqual([]);
  await task.getByRole('button', { name: 'Confirm exchange' }).click();
  await expect(page.getByRole('region', { name: 'Waiting for the other student' }).getByText('Seller: Waiting')).toBeVisible();
});

test('closed transaction shows the reason and keeps its activity log available', async ({ page }) => {
  await mockMarketplace(page, 'buyer');
  await page.route('**/api/v1/transactions/3', route => route.fulfill({
    json: {
      ...transaction, status: 'cancelled',
      history: [{ id: 1, actorUserId: 8, event: 'rejected', fromStatus: 'pending', toStatus: 'cancelled', reason: 'The item is no longer available.', createdAt: timestamp }],
    },
  }));
  await page.goto('/transactions/3');
  const summary = page.getByRole('region', { name: 'Transaction closed' });
  await expect(summary.getByText('Reason: The item is no longer available.')).toBeVisible();
  const log = page.locator('.transaction-history');
  const disclosure = log.locator('summary');
  const event = log.getByText('Request declined');
  await expect(disclosure).toContainText('1 update');
  await expect(event).toBeHidden();
  await disclosure.focus();
  await page.keyboard.press('Enter');
  await expect(event).toBeVisible();
  await page.keyboard.press('Space');
  await expect(event).toBeHidden();
  await disclosure.click();
  await expect(event).toBeVisible();
});
