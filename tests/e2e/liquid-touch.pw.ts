import { expect, test } from '@playwright/test';
import { mockMarketplace } from './support/mock-marketplace';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
for (const fallback of [false, true]) {
  test('LAN touchscreen liquid motion, CSS fallback: ' + fallback, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await mockMarketplace(page, 'buyer');
    await page.goto(process.env.CPSU_PHONE_URL || '/');
    const nav = page.getByRole('navigation', { name: 'Primary' });
    const liquid = nav.locator('.site-tabbar__liquid');
    await expect(liquid).toBeVisible();
    await liquid.evaluate((node, fallback) => {
      if (fallback) Object.defineProperty(node, 'animate', { value: undefined });
      const element = node as HTMLElement;
      let frames = 0;
      let maxScale = 1;
      let morphed = false;
      const track = element.closest('.site-tabbar__tabs')!;
      const observer = new MutationObserver(() => {
        observer.disconnect();
        const start = performance.now();
        const sample = () => {
          const style = getComputedStyle(element);
          const matrix = style.transform;
          const scale = matrix === 'none' ? 1 : new DOMMatrixReadOnly(matrix).a;
          maxScale = Math.max(maxScale, scale);
          morphed ||= style.borderTopLeftRadius.includes('%');
          frames++;
          if (performance.now() - start < 800) requestAnimationFrame(sample);
          else element.dataset.phoneMotion = JSON.stringify({ frames, maxScale, morphed });
        };
        requestAnimationFrame(sample);
      });
      observer.observe(track, { attributes: true, attributeFilter: ['style'] });
    }, fallback);
    await nav.getByRole('link', { name: 'Explore' }).tap();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(liquid).toHaveAttribute('data-phone-motion', /maxScale/);
    const result = JSON.parse((await liquid.getAttribute('data-phone-motion'))!);
    expect(result.maxScale).toBeGreaterThan(1.25);
    expect(result.morphed).toBe(true);
    expect(result.frames).toBeGreaterThan(5);
  });
}

