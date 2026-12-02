import { expect, test, type Page } from '@playwright/test';
import { mockMarketplace } from './support/mock-marketplace';

async function scrollDown(page: Page) {
  await page.evaluate(() => {
    document.body.style.minHeight = '350vh';
    window.scrollTo(0, 900);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
}

async function activatePrimaryTab(page: Page, pathname: string) {
  const area = (page.viewportSize()?.width ?? 1280) <= 600 ? '.tabbar' : '.site-nav';
  // Clicking via the DOM avoids Playwright automatically scrolling the desktop header into view.
  await page.evaluate(selector => {
    const anchor = document.querySelector<HTMLAnchorElement>(selector);
    if (!anchor) throw new Error(`Primary navigation link not found: ${selector}`);
    anchor.click();
  }, `${area} a[href="${pathname}"]`);
}

async function expectAtTop(page: Page) {
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(20);
}

test('reselecting Explore scrolls to top without resetting active filters', async ({ page }) => {
  await mockMarketplace(page);
  await page.goto('/explore?type=service');
  await expect(page.getByRole('heading', { name: 'Explore listings' })).toBeVisible();
  await scrollDown(page);
  await activatePrimaryTab(page, '/explore');
  await expectAtTop(page);
  await expect(page).toHaveURL(/\/explore\?type=service$/);
});

test('Home, Explore and Profile tabs scroll to top both when switched and reselected', async ({ page }) => {
  await mockMarketplace(page, 'buyer');
  await page.goto('/profile');
  await scrollDown(page);
  await activatePrimaryTab(page, '/profile');
  await expectAtTop(page);
  await scrollDown(page);
  await activatePrimaryTab(page, '/explore');
  await expect(page).toHaveURL(/\/explore$/);
  await expectAtTop(page);
  await scrollDown(page);
  await activatePrimaryTab(page, '/');
  await expect(page).toHaveURL(/\/$/);
  await expectAtTop(page);
});

test('mobile navigation expands the active tab and keeps Sell separate', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await mockMarketplace(page, 'buyer');
  await page.goto('/');

  const nav = page.getByRole('navigation', { name: 'Primary' });
  const home = nav.getByRole('link', { name: 'Home' });
  const sell = nav.getByRole('link', { name: 'Sell' });
  const explore = nav.getByRole('link', { name: 'Explore' });
  const group = nav.locator('.site-tabbar__tabs');
  const indicator = group.locator('.site-tabbar__indicator');
  const liquid = indicator.locator('.site-tabbar__liquid');
  await expect(home).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link')).toHaveCount(5);

  for (const link of await nav.getByRole('link').all()) {
    const target = await link.boundingBox();
    expect(target!.width).toBeGreaterThanOrEqual(44);
    expect(target!.height).toBeGreaterThanOrEqual(44);
  }
  const groupBox = (await group.boundingBox())!;
  expect((await sell.boundingBox())!.x).toBeGreaterThan(groupBox.x + groupBox.width);
  expect((await home.boundingBox())!.width).toBeGreaterThan((await explore.boundingBox())!.width);

  await home.focus();
  await page.keyboard.press('Tab');
  await expect(explore).toBeFocused();
  await expect(explore).toHaveCSS('outline-style', 'solid');
  const originalLeft = (await indicator.boundingBox())!.x;
  await group.evaluate(track => {
    const blob = track.querySelector<HTMLElement>('.site-tabbar__liquid')!;
    const observer = new MutationObserver(() => {
      const stretches = blob.getAnimations().some(animation => animation.effect instanceof KeyframeEffect
        && animation.effect.getKeyframes().some(frame => Number(/^scale\(([0-9.]+)/.exec(String(frame.transform))?.[1]) >= 1.3 && String(frame.borderRadius).includes('%')));
      blob.dataset.stretched = String(stretches);
      const active = track.querySelector('[data-highlighted="true"]')!;
      const offsets = [...active.querySelectorAll('.site-tabbar__icon, .site-tabbar__label')].map(layer =>
        layer.getAnimations().flatMap(animation => animation.effect instanceof KeyframeEffect
          ? animation.effect.getKeyframes().map(frame => frame.transform).filter(Boolean)
          : []));
      blob.dataset.parallax = offsets.map(frames => frames[0]).join(',');
      observer.disconnect();
    });
    observer.observe(track, { attributes: true, attributeFilter: ['style'] });
  });
  await page.keyboard.press('Enter');
  await expect(explore).toHaveAttribute('aria-current', 'page');
  await expect(liquid).toHaveAttribute('data-stretched', 'true');
  await expect(liquid).toHaveAttribute('data-parallax', 'translateX(-6px),translateX(-11px)');
  await expect(explore.locator('.site-tabbar__label')).toHaveCSS('opacity', '1');
  await expect(home.locator('.site-tabbar__label')).toHaveCSS('opacity', '0');
  await expect.poll(async () => Math.abs((await indicator.boundingBox())!.x - (await explore.boundingBox())!.x)).toBeLessThan(1);
  expect((await indicator.boundingBox())!.x).toBeGreaterThan(originalLeft);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(indicator).toHaveCSS('transition-duration', '0s');
  await expect(explore).toHaveCSS('transition-duration', '0s');
  await home.click();
  await expect(home).toHaveAttribute('aria-current', 'page');
  expect(await liquid.evaluate(blob => blob.getAnimations().length)).toBe(0);
  await expect(home.locator('.site-tabbar__icon')).toHaveCSS('transform', 'none');
  await expect(home.locator('.site-tabbar__label')).toHaveCSS('transform', 'none');
});

test('holding and sliding previews a tab until release', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockMarketplace(page, 'buyer');
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  const home = nav.getByRole('link', { name: 'Home' });
  const explore = nav.getByRole('link', { name: 'Explore' });
  const profile = nav.getByRole('link', { name: 'Profile' });
  await expect(home).toHaveAttribute('aria-current', 'page');

  const touch = testInfo.project.name === 'mobile-chrome' ? await page.context().newCDPSession(page) : null;
  const center = async (link: typeof home) => {
    const { x, y, width, height } = (await link.boundingBox())!;
    return { x: x + width / 2, y: y + height / 2 };
  };
  const press = async ({ x, y }: { x: number; y: number }) => {
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    else { await page.mouse.move(x, y); await page.mouse.down(); }
  };
  const move = async ({ x, y }: { x: number; y: number }) => {
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    else await page.mouse.move(x, y);
  };
  const release = async () => {
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
  };

  const explorePoint = await center(explore);
  await press(await center(home));
  await expect(nav).toHaveAttribute('data-sliding', 'true');
  await move(explorePoint);
  await expect(explore).toHaveAttribute('data-highlighted', 'true');
  await expect(home).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(/\/$/);
  await release();
  await expect(page).toHaveURL(/\/explore$/);
  await expect(explore).toHaveAttribute('aria-current', 'page');

  const profilePoint = await center(profile);
  await press(await center(explore));
  await expect(nav).toHaveAttribute('data-sliding', 'true');
  await move(profilePoint);
  await expect(profile).toHaveAttribute('data-highlighted', 'true');
  await move({ x: profilePoint.x, y: profilePoint.y - 75 });
  await release();
  await expect(nav).toHaveAttribute('data-sliding', 'false');
  await expect(explore).toHaveAttribute('data-highlighted', 'true');
  await expect(page).toHaveURL(/\/explore$/);
});
