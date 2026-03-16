/**
 * 测试套件 3：Dock 栏交互
 *
 * 覆盖场景：
 * - T 键打开 Dock 栏
 * - 左右键切换 Dock App
 * - 上键打开 App（弹出侧边面板）
 * - 下键关闭 Dock
 */

import { test, expect } from '@playwright/test';
import { waitForAppReady, pressKey } from './helpers';

test.describe('Dock 栏交互', () => {
  test.beforeEach(async ({ page }) => {
    await waitForAppReady(page);
  });

  test('TC-20: T 键打开 Dock 栏', async ({ page }) => {
    await pressKey(page, 't');
    await page.waitForTimeout(300);
    // Dock 栏应该出现
    const dock = page.locator('[class*="dock"]').first();
    await expect(dock).toBeVisible({ timeout: 3000 });
  });

  test('TC-21: Dock 打开后按上键弹出侧边面板', async ({ page }) => {
    // 打开 Dock
    await pressKey(page, 't');
    await page.waitForTimeout(400);

    // 按上键确认选中的 App
    await pressKey(page, 'ArrowUp');
    await page.waitForTimeout(600);

    // 应该弹出侧边面板
    const panel = page.locator('.side-panel-card').first();
    await expect(panel).toBeVisible({ timeout: 5000 });
  });

  test('TC-22: Dock 打开后按下键关闭 Dock', async ({ page }) => {
    await pressKey(page, 't');
    await page.waitForTimeout(400);

    const dock = page.locator('[class*="dock"]').first();
    await expect(dock).toBeVisible();

    await pressKey(page, 'ArrowDown');
    await page.waitForTimeout(400);

    // Dock 应该关闭
    await expect(dock).not.toBeVisible({ timeout: 3000 });
  });
});
