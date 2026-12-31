import { test, expect } from '@playwright/test';
import { loginWithDemo, createTestPngBuffer } from './helpers.js';

test.describe('Feed Composer, Interactions & Image Cropper', () => {
  test('compose post with hashtag & emoji, comment, hover reaction picker, and confirm delete', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await loginWithDemo(page, 'Creator');

    const uniqueTag = 'e2eplay';
    const postText = `Hello from Playwright E2E #${uniqueTag} `;

    const textarea = page.locator('textarea').first();
    await textarea.fill(postText);

    // Open EmojiPickerButton and pick an emoji
    const emojiBtn = page.getByRole('button', { name: /Add emoji/i }).first();
    await emojiBtn.click();
    const emojiDialog = page.getByRole('dialog', { name: /Add emoji/i });
    await expect(emojiDialog).toBeVisible();
    await emojiDialog.getByRole('button', { name: '😊' }).first().click();
    if (await emojiDialog.isVisible().catch(() => false)) {
      await page.keyboard.press('Escape');
    }

    await page.getByRole('button', { name: /^Publish$/i }).click();

    const newPostCard = page.locator('article', { hasText: `#${uniqueTag}` }).first();
    await expect(newPostCard).toBeVisible({ timeout: 10_000 });
    await expect(newPostCard.locator('a', { hasText: `#${uniqueTag}` })).toBeVisible();

    // Hover Like button to reveal 5-reaction popover
    const likeArea = newPostCard.locator('.position-relative', { has: page.locator('button i.bi-heart, button i.bi-heart-fill') }).first();
    if (await likeArea.isVisible().catch(() => false)) {
      await likeArea.hover();
      await expect(newPostCard.locator('.veylo-reaction-picker')).toBeVisible({ timeout: 5_000 });
    }

    // Open comments & add a reply
    const commentToggle = newPostCard.locator('button', { has: page.locator('i.bi-chat') }).first();
    await commentToggle.click();
    const commentInput = newPostCard.locator('input[placeholder*="comment" i], input[placeholder*="reply" i], input[type="text"]').last();
    await commentInput.fill('Great E2E comment!');
    await newPostCard.getByRole('button', { name: /Comment|Reply|Post/i }).last().click();
    await expect(newPostCard.getByText('Great E2E comment!')).toBeVisible({ timeout: 10_000 });

    // Delete post via confirmation popup
    const deleteIconBtn = newPostCard.locator('button.text-danger', { has: page.locator('i.bi-trash') }).first();
    await deleteIconBtn.click();
    const confirmDialog = page.locator('[role="dialog"]').last();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: /Delete Post/i }).click();
    await expect(page.locator('article', { hasText: `#${uniqueTag}` })).toHaveCount(0, { timeout: 10_000 });

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('avatar upload opens circular ImageCropperModal, adjusts zoom/rotate, and applies crop', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await loginWithDemo(page, 'Creator');
    await page.goto('/profile/edit');
    await expect(page.locator('input[type="file"]').first()).toBeAttached();

    const pngBuffer = createTestPngBuffer(400, 400, [79, 70, 229]);
    const avatarFileInput = page.locator('input[type="file"]').first();
    await avatarFileInput.setInputFiles({
      name: 'e2e-avatar.png',
      mimeType: 'image/png',
      buffer: pngBuffer,
    });

    const cropDialog = page.locator('.veylo-cropper-backdrop[role="dialog"]');
    await expect(cropDialog).toBeVisible({ timeout: 10_000 });
    await expect(cropDialog.locator('.veylo-cropper-circle-mask')).toBeVisible();
    await expect(cropDialog.locator('#veyloCropZoom')).toBeVisible();

    // Rotate 90° and zoom slightly
    await cropDialog.getByRole('button', { name: /Rotate/i }).click();
    await cropDialog.locator('#veyloCropZoom').fill('1.2');

    // Wait for upload response after clicking Apply Crop
    const uploadResponse = page.waitForResponse(
      (res) => res.url().includes('/users/me/avatar') && res.request().method() === 'POST'
    );
    await cropDialog.getByRole('button', { name: /Apply Crop/i }).click();

    const res = await uploadResponse;
    expect(res.status()).toBeLessThan(300);
    await expect(cropDialog).toBeHidden({ timeout: 10_000 });

    expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
  });
});
