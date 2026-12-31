import { test, expect } from '@playwright/test';
import { loginWithDemo, logoutUser, assertNoHorizontalOverflow } from './helpers.js';

test.describe('Stories, Reels, Messaging & Admin Console', () => {
  test('stories viewer, vertical/grid reels with safety notice, and live messaging work', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await loginWithDemo(page, 'Creator');

    // Stories Viewer
    await page.goto('/stories');
    await page.waitForLoadState('networkidle').catch(() => {});
    const storyCard = page.locator('.veylo-card[style*="cursor: pointer"]').first();
    if (await storyCard.isVisible().catch(() => false)) {
      await storyCard.click();
      const viewer = page.locator('[role="dialog"]').last();
      await expect(viewer).toBeVisible({ timeout: 8_000 });
      await page.keyboard.press('Escape');
      await expect(viewer).toBeHidden({ timeout: 8_000 });
    }

    // Reels vertical & grid + Content Safety notice
    await page.goto('/reels');
    await page.waitForLoadState('networkidle').catch(() => {});
    await assertNoHorizontalOverflow(page, '/reels');
    await page.getByRole('button', { name: /Grid/i }).click();
    await page.getByRole('button', { name: /Vertical/i }).click();
    await page.getByRole('button', { name: /Upload Reel/i }).click();
    await expect(page.locator('.alert-info')).toBeVisible();

    // Messaging
    await page.goto('/messages');
    await page.waitForLoadState('networkidle').catch(() => {});
    const firstConvo = page.locator('.list-group-item').first();
    await expect(firstConvo).toBeVisible({ timeout: 10_000 });
    await firstConvo.click();
    const msgInput = page.locator('input[placeholder*="message" i], textarea[placeholder*="message" i]').first();
    if (await msgInput.isVisible().catch(() => false)) {
      const msgText = `Playwright live ping ${Date.now()}`;
      await msgInput.fill(msgText);
      await msgInput.press('Enter');
      await expect(page.getByText(msgText)).toBeVisible({ timeout: 10_000 });
    }

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('admin dashboard overview and reel content safety settings load', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await loginWithDemo(page, 'Admin');
    await page.goto('/admin');
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page.getByText(/Sumsub/i).first()).toBeVisible({ timeout: 10_000 });

    await page.goto('/admin/settings');
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page.getByText(/Reel/i).first()).toBeVisible({ timeout: 10_000 });

    await logoutUser(page);
    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });
});
