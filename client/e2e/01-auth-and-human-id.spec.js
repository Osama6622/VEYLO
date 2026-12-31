import { test, expect } from '@playwright/test';
import { loginWithDemo, logoutUser } from './helpers.js';

test.describe('Authentication & VEYLO Human ID', () => {
  test('landing page renders branding and links, auth flow works, and logout protects /feed', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('VEYLO').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Sign In/i }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Explore/i }).first()).toBeVisible();

    // Sign in as Creator (Osama Noshy)
    await loginWithDemo(page, 'Creator');
    await expect(page).toHaveURL(/\/feed/);
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10_000 });

    // Visit Human ID status page (already verified)
    await page.goto('/verify-identity');
    await expect(page.getByText(/VEYLO Human ID/i).first()).toBeVisible();

    // Log out and verify protected route redirects to /login
    await logoutUser(page);
    await page.goto('/feed');
    await expect(page).toHaveURL(/\/login/);

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('unverified user can start Sumsub sandbox verification session', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await loginWithDemo(page, 'Unverified');
    await page.goto('/verify-identity');

    const consent = page.locator('#idConsent');
    await consent.check();
    await page.getByRole('button', { name: /Start|Retry/i }).click();

    await expect(page.locator('span.badge', { hasText: 'SANDBOX' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: /Approve Human ID/i })).toBeVisible();

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });
});
