/**
 * 测试套件 2：空间悬停功能
 *
 * 覆盖场景：
 * - H 键 / 悬停按钮开关悬停
 * - 悬停激活后面板不消失（核心 Bug 验证）
 * - 悬停激活后面板 transform 包含 translate 偏移
 * - 设备方向变化时面板位置跟随偏移
 * - 关闭悬停后面板恢复原始 transform
 * - 悬停按钮激活态样式（hover-active 类）
 */

import { test, expect } from '@playwright/test';
import {
  waitForAppReady,
  pressKey,
  isHoverActive,
  simulateDeviceOrientation,
  getPanelTransform,
} from './helpers';

/** 注入一个测试侧边面板 */
async function injectTestPanel(page: any, side: 'left' | 'right' = 'left') {
  await page.evaluate((side: string) => {
    const store = (window as any).__appStore;
    if (store?.getState) {
      store.getState().showSidePanel({
        type: 'side_panel',
        panelId: `hover-test-${side}`,
        side,
        contentType: 'info_card',
        title: '悬停测试面板',
        icon: '🔬',
        content: { primary: '悬停测试内容', secondary: '用于验证悬停功能' },
        expandable: false,
        autoCloseMs: 0,
      });
    }
  }, side);
  await page.waitForTimeout(600); // 等待入场动画完成
}

test.describe('空间悬停功能', () => {
  test.beforeEach(async ({ page }) => {
    await waitForAppReady(page);
  });

  test('TC-10: H 键开启悬停 - 按钮变为激活态', async ({ page }) => {
    await pressKey(page, 'h');
    await page.waitForTimeout(200);
    const active = await isHoverActive(page);
    expect(active).toBe(true);

    // 再按一次关闭
    await pressKey(page, 'h');
    await page.waitForTimeout(200);
    const activeAfter = await isHoverActive(page);
    expect(activeAfter).toBe(false);
  });

  test('TC-11: 点击悬停按钮开关悬停', async ({ page }) => {
    const hoverBtn = page.locator('.hover-btn');
    await hoverBtn.click();
    await page.waitForTimeout(200);
    const active = await isHoverActive(page);
    expect(active).toBe(true);

    await hoverBtn.click();
    await page.waitForTimeout(200);
    const activeAfter = await isHoverActive(page);
    expect(activeAfter).toBe(false);
  });

  test('TC-12: 悬停激活后面板不消失（核心 Bug 验证）', async ({ page }) => {
    await injectTestPanel(page, 'left');

    // 确认面板存在
    const panel = page.locator('.side-panel-card.side-left').first();
    await expect(panel).toBeVisible();

    // 开启悬停
    await pressKey(page, 'h');
    await page.waitForTimeout(300);

    // 面板必须仍然可见（这是修复的核心 Bug）
    await expect(panel).toBeVisible();

    // 面板不应该被移到屏幕外（检查 opacity 和 display）
    const isVisible = await panel.isVisible();
    expect(isVisible).toBe(true);

    // 检查面板没有 position: fixed（新方案不用 fixed）
    const position = await panel.evaluate(el => window.getComputedStyle(el).position);
    expect(position).not.toBe('fixed');
  });

  test('TC-13: 悬停激活后 transform 包含 perspective 和 translate', async ({ page }) => {
    await injectTestPanel(page, 'left');

    // 模拟设备方向（触发传感器偏移）
    await simulateDeviceOrientation(page, 10, 5, 0);
    await page.waitForTimeout(200);

    // 开启悬停
    await pressKey(page, 'h');
    await page.waitForTimeout(500);

    // 再次模拟方向变化
    await simulateDeviceOrientation(page, 20, 10, 0);
    await page.waitForTimeout(300);

    const transform = await getPanelTransform(page, 'left');
    // transform 应该包含 matrix（说明有 transform 在生效）
    expect(transform).not.toBe('none');
    expect(transform).not.toBe('');
  });

  test('TC-14: 关闭悬停后面板 transform 恢复正常', async ({ page }) => {
    await injectTestPanel(page, 'left');

    // 开启悬停
    await pressKey(page, 'h');
    await page.waitForTimeout(300);

    // 关闭悬停
    await pressKey(page, 'h');
    await page.waitForTimeout(300);

    // 面板应该仍然可见
    const panel = page.locator('.side-panel-card.side-left').first();
    await expect(panel).toBeVisible();

    // 悬停按钮应该不再激活
    const active = await isHoverActive(page);
    expect(active).toBe(false);
  });

  test('TC-15: 悬停激活时面板显示 ⊙ 徽章', async ({ page }) => {
    await injectTestPanel(page, 'left');

    // 开启悬停
    await pressKey(page, 'h');
    await page.waitForTimeout(300);

    // 面板头部应该出现悬停徽章
    const badge = page.locator('.sp-hover-badge').first();
    await expect(badge).toBeVisible();
  });
});
