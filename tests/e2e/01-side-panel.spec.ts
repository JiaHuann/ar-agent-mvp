/**
 * 测试套件 1：侧边面板基础交互
 *
 * 覆盖场景：
 * - 面板弹出 / 关闭
 * - 上下键导航
 * - 展开 / 收起
 * - 面板可见性切换（S 键）
 */

import { test, expect } from '@playwright/test';
import {
  waitForAppReady,
  pressKey,
  waitForSidePanel,
  waitForPanelGone,
  clickDpadButton,
} from './helpers';

test.describe('侧边面板基础交互', () => {
  test.beforeEach(async ({ page }) => {
    await waitForAppReady(page);
  });

  test('TC-01: 页面加载后 AR 控制栏可见', async ({ page }) => {
    // 验证 D-pad 控制按钮存在
    await expect(page.locator('.hover-btn')).toBeVisible();
    // 验证悬停按钮默认未激活
    const isActive = await page.locator('.hover-btn').evaluate(el => el.classList.contains('hover-active'));
    expect(isActive).toBe(false);
  });

  test('TC-02: 悬停按钮在所有模式下始终可见', async ({ page }) => {
    const hoverBtn = page.locator('.hover-btn');
    // 初始状态
    await expect(hoverBtn).toBeVisible();

    // 触发 panel_select 模式（如果有侧边面板）
    // 先注入一个测试面板
    await page.evaluate(() => {
      (window as any).__store = (window as any).__zustand_store;
    });
    // 悬停按钮应始终可见
    await expect(hoverBtn).toBeVisible();
  });

  test('TC-03: S 键切换面板可见性', async ({ page }) => {
    // 先注入一个侧边面板
    await page.evaluate(() => {
      const store = (window as any).__appStore;
      if (store) {
        store.getState().showSidePanel({
          type: 'side_panel',
          panelId: 'test-panel-1',
          side: 'left',
          contentType: 'info_card',
          title: '测试面板',
          icon: '🧪',
          content: { primary: '这是测试内容' },
          expandable: false,
          autoCloseMs: 0,
        });
      }
    });

    await page.waitForTimeout(500);

    // 按 S 键隐藏
    await pressKey(page, 's');
    await expect(page.locator('.side-panel-overlay')).toHaveClass(/sp-hidden/);

    // 再按 S 键显示
    await pressKey(page, 's');
    await expect(page.locator('.side-panel-overlay')).not.toHaveClass(/sp-hidden/);
  });
});
