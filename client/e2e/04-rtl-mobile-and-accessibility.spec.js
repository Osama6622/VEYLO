import { test, expect } from '@playwright/test';
import {
  loginWithDemo,
  setLanguage,
  assertNoHorizontalOverflow,
  assertAccessible,
} from './helpers.js';

const PUBLIC_ROUTES = ['/', '/explore', '/login', '/join/osama_noshy'];
const AUTH_ROUTES = ['/feed', '/reels', '/profile/osama_noshy', '/settings/account'];

test.describe('RTL, Mobile Overflow & WCAG A/AA Accessibility', () => {
  test('public routes pass LTR/RTL overflow and axe-core checks', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    for (const lang of ['en', 'ar']) {
      for (const route of PUBLIC_ROUTES) {
        await page.goto(route);
        await page.waitForLoadState('networkidle').catch(() => {});
        await setLanguage(page, lang);
        await page.waitForTimeout(150);

        const label = `${route} [${lang}]`;
        await assertNoHorizontalOverflow(page, label);
        await assertAccessible(page, label);
      }
    }

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('authenticated routes pass LTR/RTL overflow and axe-core checks', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await loginWithDemo(page, 'Creator');

    for (const lang of ['en', 'ar']) {
      for (const route of AUTH_ROUTES) {
        await page.goto(route);
        await page.waitForLoadState('networkidle').catch(() => {});
        await setLanguage(page, lang);
        await page.waitForTimeout(150);

        const label = `${route} [${lang}]`;
        await assertNoHorizontalOverflow(page, label);
        await assertAccessible(page, label);
      }
    }

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });
});
