import { test, expect } from '@playwright/test';
import { mockMarketplace } from './support/mock-marketplace';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test('motion contract: ' + reducedMotion, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await mockMarketplace(page, 'buyer');
    await page.goto('/');
    const route = page.locator('.page-transition');
    await expect(route).toHaveCSS('animation-name', reducedMotion === 'reduce' ? 'none' : 'cpsu-route-in');
    await expect(route).toHaveCSS('transform', 'none');
    // Probe the shared stylesheet without depending on network loading duration.
    const styles = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.innerHTML = '<div class="skeleton-block"></div><div class="swipe-conversation-foreground" data-open="true"></div><dialog class="store-follow-dialog">Dialog</dialog>';
      document.body.append(probe);
      const skeleton = probe.children[0];
      const swipe = probe.children[1];
      const dialog = probe.children[2] as HTMLDialogElement;
      dialog.showModal();
      const result = {
        skeletonAnimation: getComputedStyle(skeleton).animationName,
        swipeTransition: getComputedStyle(swipe).transitionDuration,
        swipeTransform: getComputedStyle(swipe).transform,
        dialogTransition: getComputedStyle(dialog).transitionDuration,
        dialogOpen: dialog.open,
      };
      dialog.close();
      probe.remove();
      return result;
    });
    expect(styles.skeletonAnimation).toBe('none');
    expect(styles.swipeTransform).not.toBe('none');
    expect(styles.swipeTransition).toBe(reducedMotion === 'reduce' ? '0s' : '0.18s');
    expect(styles.dialogOpen).toBe(true);
    if (reducedMotion === 'reduce') expect(styles.dialogTransition).toBe('0s');
  });
}

