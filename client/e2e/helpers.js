import zlib from 'zlib';
import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a valid RGBA PNG buffer in memory using Node's built-in zlib.
 */
export function createTestPngBuffer(width = 400, height = 400, rgb = [79, 70, 229]) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowSize = 1 + width * 4;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // no filter
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = rgb[0];
      raw[px + 1] = rgb[1];
      raw[px + 2] = rgb[2];
      raw[px + 3] = 255;
    }
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export async function loginWithDemo(page, demoButtonLabel = 'Creator') {
  await page.goto('/login');
  await page.getByRole('button', { name: demoButtonLabel, exact: true }).click();
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/feed/, { timeout: 15_000 });
  await page.waitForLoadState('networkidle').catch(() => {});

  // Defensively dismiss onboarding modal if a fresh account triggers it
  const skipBtn = page.getByRole('button', { name: /Skip|تخطي/i });
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click();
  }
}

export async function logoutUser(page) {
  const logoutBtn = page.locator('header button[aria-label*="Log out"], header button[title*="Log out"], header button[title*="تسجيل الخروج"]').first();
  if (await logoutBtn.isVisible().catch(() => false)) {
    await logoutBtn.click();
    await expect(page).toHaveURL(/\/($|login)/, { timeout: 10_000 });
    return;
  }
  await page.evaluate(() => {
    localStorage.removeItem('veylo_access_token');
    localStorage.removeItem('veylo_user');
  });
  await page.goto('/login');
}

export async function setLanguage(page, targetLang = 'en') {
  const expectedDir = targetLang === 'ar' ? 'rtl' : 'ltr';
  const currentDir = await page.evaluate(() => document.documentElement.dir || 'ltr');
  if (currentDir !== expectedDir) {
    const toggleBtn = page.locator('header button', {
      hasText: targetLang === 'ar' ? 'العربية' : 'EN',
    }).first();
    await toggleBtn.click();
  }
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dir))
    .toBe(expectedDir);
}

export async function assertNoHorizontalOverflow(page, label = '') {
  const result = await page.evaluate(() => {
    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    const offenders = [];
    if (scrollWidth > innerWidth + 1) {
      const els = document.querySelectorAll('body *');
      for (const el of els) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.right > innerWidth + 2) {
          offenders.push({
            tag: el.tagName.toLowerCase(),
            cls: (el.className || '').toString().slice(0, 60),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
          });
          if (offenders.length >= 6) break;
        }
      }
    }
    return { scrollWidth, innerWidth, offenders };
  });

  expect(
    result.scrollWidth,
    `Horizontal overflow on ${label}: scrollWidth=${result.scrollWidth} > innerWidth=${result.innerWidth}. Offenders: ${JSON.stringify(result.offenders)}`
  ).toBeLessThanOrEqual(result.innerWidth + 1);
}

export async function assertAccessible(page, label = '') {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();

  const serious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious'
  );

  if (serious.length > 0) {
    const formatted = serious
      .map(
        (v) =>
          `[${v.impact.toUpperCase()}] ${v.id}: ${v.help}\n` +
          v.nodes
            .slice(0, 4)
            .map((n) => `  - ${n.target.join(' ')} (${n.failureSummary?.split('\n')[0] || ''})`)
            .join('\n')
      )
      .join('\n');
    expect(serious, `Axe WCAG violations on ${label}:\n${formatted}`).toEqual([]);
  }
}
