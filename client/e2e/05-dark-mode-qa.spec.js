import fs from 'fs';
import path from 'path';
import { test, expect } from '@playwright/test';
import {
  loginWithDemo,
  logoutUser,
  setLanguage,
  assertNoHorizontalOverflow,
  assertAccessible,
} from './helpers.js';

const SCREENSHOT_DIR =
  '/Users/osamanoshy/.gemini/antigravity/brain/b85ced28-d12d-4b9e-b65b-934f06b65dd5';

const PUBLIC_ROUTES = ['/', '/login', '/explore'];
const CREATOR_ROUTES = [
  '/feed',
  '/profile/osama_noshy',
  '/profile/edit',
  '/stories',
  '/reels',
  '/messages',
  '/creator',
  '/settings/account',
];
const ADMIN_ROUTES = ['/admin'];

function ensureScreenshotDir() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function assertDarkThemeAttributes(page, label = '') {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme')), {
      message: `Expected data-theme="dark" on ${label}`,
    })
    .toBe('dark');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.getAttribute('data-bs-theme')), {
      message: `Expected data-bs-theme="dark" on ${label}`,
    })
    .toBe('dark');
}

async function enableDarkModeViaHeader(page) {
  const currentTheme = await page.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    bsTheme: document.documentElement.getAttribute('data-bs-theme'),
  }));

  if (currentTheme.theme !== 'dark' || currentTheme.bsTheme !== 'dark') {
    const toggleBtn = page
      .locator('header button[aria-label="Toggle color theme"], header button[aria-label="تبديل المظهر"]')
      .first();
    await expect(toggleBtn).toBeVisible({ timeout: 10_000 });
    await toggleBtn.click();
  }

  await assertDarkThemeAttributes(page, 'after header theme toggle');
}

/**
 * Measures WCAG 2.1 contrast ratio between a foreground color (element or pseudo-element)
 * and the element's effective alpha-composited background color.
 */
async function measureContrast(locator, { pseudo = null, label = '' } = {}) {
  await expect(locator, `Element not visible for contrast check: ${label}`).toBeVisible({
    timeout: 10_000,
  });

  return locator.evaluate((el, pseudoEl) => {
    const parseColor = (raw) => {
      if (!raw || raw === 'transparent') return [0, 0, 0, 0];
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = raw;
      const normalized = ctx.fillStyle;
      if (normalized.startsWith('#')) {
        const hex = normalized.slice(1);
        if (hex.length === 6) {
          return [
            parseInt(hex.slice(0, 2), 16),
            parseInt(hex.slice(2, 4), 16),
            parseInt(hex.slice(4, 6), 16),
            1,
          ];
        }
      }
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      return [data[0], data[1], data[2], data[3] / 255];
    };

    const composite = (fg, bg) => {
      const a = fg[3] + bg[3] * (1 - fg[3]);
      if (a === 0) return [0, 0, 0, 0];
      return [
        (fg[0] * fg[3] + bg[0] * bg[3] * (1 - fg[3])) / a,
        (fg[1] * fg[3] + bg[1] * bg[3] * (1 - fg[3])) / a,
        (fg[2] * fg[3] + bg[2] * bg[3] * (1 - fg[3])) / a,
        a,
      ];
    };

    const relativeLuminance = ([r, g, b]) => {
      const lin = [r, g, b].map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    };

    const getEffectiveBg = (node) => {
      const layers = [];
      let cur = node;
      while (cur && cur.nodeType === 1) {
        const bg = parseColor(getComputedStyle(cur).backgroundColor);
        if (bg[3] > 0) layers.push(bg);
        if (bg[3] >= 0.999) break;
        cur = cur.parentElement;
      }
      // Fallback canvas base
      let acc = [255, 255, 255, 1];
      for (let i = layers.length - 1; i >= 0; i--) {
        acc = composite(layers[i], acc);
      }
      return acc;
    };

    const style = getComputedStyle(el, pseudoEl || null);
    const rawFg = parseColor(style.color);
    const opacity = parseFloat(style.opacity || '1');
    const fgWithOpacity = [rawFg[0], rawFg[1], rawFg[2], rawFg[3] * (Number.isNaN(opacity) ? 1 : opacity)];
    const bg = getEffectiveBg(el);
    const effectiveFg = composite(fgWithOpacity, bg);

    const l1 = relativeLuminance(effectiveFg);
    const l2 = relativeLuminance(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

    return {
      ratio: Number(ratio.toFixed(2)),
      fgRaw: style.color,
      fgOpacity: opacity,
      effectiveFg: `rgb(${Math.round(effectiveFg[0])}, ${Math.round(effectiveFg[1])}, ${Math.round(effectiveFg[2])})`,
      effectiveBg: `rgb(${Math.round(bg[0])}, ${Math.round(bg[1])}, ${Math.round(bg[2])})`,
      placeholder: pseudoEl === '::placeholder' ? el.getAttribute('placeholder') || '' : undefined,
      text: el.textContent?.trim().slice(0, 60) || '',
    };
  }, pseudo);
}

async function waitForRouteReady(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(200);
}

async function captureDarkScreenshot(page, filename) {
  ensureScreenshotDir();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage: false,
  });
}

test.describe('Dark Mode QA (EN LTR & AR RTL, WCAG Contrast & Visual Checks)', () => {
  test.setTimeout(120_000);

  test('public routes pass Dark Mode theme sync, overflow, and axe-core checks', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await waitForRouteReady(page);
    await enableDarkModeViaHeader(page);

    for (const lang of ['en', 'ar']) {
      for (const route of PUBLIC_ROUTES) {
        await page.goto(route);
        await waitForRouteReady(page);
        await setLanguage(page, lang);
        await assertDarkThemeAttributes(page, `${route} [${lang}]`);
        await page.waitForTimeout(150);

        const label = `DARK ${route} [${lang}]`;
        await assertNoHorizontalOverflow(page, label);
        await assertAccessible(page, label);
      }
    }

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('authenticated creator routes pass Dark Mode checks, contrast assertions & screenshots', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await loginWithDemo(page, 'Creator');
    await waitForRouteReady(page);
    await enableDarkModeViaHeader(page);

    const screenshotMap = {
      '/feed': 'dark-feed.png',
      '/profile/osama_noshy': 'dark-profile-osama-noshy.png',
      '/creator': 'dark-creator.png',
    };

    for (const lang of ['en', 'ar']) {
      for (const route of CREATOR_ROUTES) {
        await page.goto(route);
        await waitForRouteReady(page);
        await setLanguage(page, lang);
        await assertDarkThemeAttributes(page, `${route} [${lang}]`);
        await page.waitForTimeout(200);

        const label = `DARK ${route} [${lang}]`;
        await assertNoHorizontalOverflow(page, label);
        await assertAccessible(page, label);

        // Explicit contrast check on header search input placeholder
        const searchInput = page.locator('header input[type="search"]').first();
        if (await searchInput.isVisible().catch(() => false)) {
          const placeholderMetrics = await measureContrast(searchInput, {
            pseudo: '::placeholder',
            label: `${label} header search placeholder`,
          });
          expect(
            placeholderMetrics.placeholder.length,
            `${label} search input should have a placeholder`
          ).toBeGreaterThan(0);
          expect(
            placeholderMetrics.ratio,
            `${label} header search placeholder contrast too low: ${placeholderMetrics.ratio}:1 (${placeholderMetrics.effectiveFg} on ${placeholderMetrics.effectiveBg}, raw=${placeholderMetrics.fgRaw}, opacity=${placeholderMetrics.fgOpacity})`
          ).toBeGreaterThanOrEqual(4.5);
        }

        // Explicit contrast check on /profile/osama_noshy Creator badge
        if (route === '/profile/osama_noshy') {
          const creatorBadgeText = lang === 'ar' ? 'صانع محتوى' : 'Creator';
          const creatorBadge = page
            .locator('.veylo-card span.badge')
            .filter({ hasText: creatorBadgeText })
            .first();
          const badgeMetrics = await measureContrast(creatorBadge, {
            label: `${label} Creator badge`,
          });
          expect(
            badgeMetrics.ratio,
            `${label} Creator badge contrast too low: ${badgeMetrics.ratio}:1 (${badgeMetrics.effectiveFg} on ${badgeMetrics.effectiveBg}, raw=${badgeMetrics.fgRaw})`
          ).toBeGreaterThanOrEqual(4.5);
        }

        if (lang === 'en' && screenshotMap[route]) {
          await captureDarkScreenshot(page, screenshotMap[route]);
        }
      }
    }

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('authenticated admin route passes Dark Mode checks & screenshot', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await loginWithDemo(page, 'Admin');
    await waitForRouteReady(page);
    await enableDarkModeViaHeader(page);

    for (const lang of ['en', 'ar']) {
      for (const route of ADMIN_ROUTES) {
        await page.goto(route);
        await waitForRouteReady(page);
        await setLanguage(page, lang);
        await assertDarkThemeAttributes(page, `${route} [${lang}]`);
        await page.waitForTimeout(200);

        const label = `DARK ${route} [${lang}]`;
        await assertNoHorizontalOverflow(page, label);
        await assertAccessible(page, label);

        if (lang === 'en') {
          await captureDarkScreenshot(page, 'dark-admin.png');
        }
      }
    }

    await logoutUser(page);
    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });
});
