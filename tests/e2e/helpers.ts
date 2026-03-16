import { Page, expect } from '@playwright/test';

/** 模拟按下方向键 */
export async function pressKey(page: Page, key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'h' | 'H' | 't' | 'T' | 's' | 'S') {
  await page.keyboard.press(key);
  await page.waitForTimeout(100);
}

/** 等待面板出现（侧边面板） */
export async function waitForSidePanel(page: Page, side: 'left' | 'right' = 'left') {
  await expect(page.locator(`.side-panel-card.side-${side}`).first()).toBeVisible({ timeout: 5000 });
}

/** 等待面板消失 */
export async function waitForPanelGone(page: Page, side: 'left' | 'right' = 'left') {
  await expect(page.locator(`.side-panel-card.side-${side}`).first()).not.toBeVisible({ timeout: 5000 });
}

/** 点击 D-pad 按钮 */
export async function clickDpadButton(page: Page, direction: 'up' | 'down' | 'left' | 'right' | 'center') {
  const btnMap: Record<string, string> = {
    up: '.dpad-up',
    down: '.dpad-down',
    left: '.dpad-left',
    right: '.dpad-right',
    center: '.hover-btn',
  };
  const btn = page.locator(btnMap[direction]);
  await expect(btn).toBeVisible({ timeout: 3000 });
  await btn.click();
  await page.waitForTimeout(150);
}

/** 等待 Dock 栏出现 */
export async function waitForDock(page: Page) {
  await expect(page.locator('.dock-bar, .dock-container, [class*="dock"]').first()).toBeVisible({ timeout: 5000 });
}

/** 获取面板的 transform 样式 */
export async function getPanelTransform(page: Page, side: 'left' | 'right' = 'left') {
  const panel = page.locator(`.side-panel-card.side-${side}`).first();
  return await panel.evaluate((el) => window.getComputedStyle(el).transform);
}

/** 检查悬停按钮是否激活 */
export async function isHoverActive(page: Page) {
  const btn = page.locator('.hover-btn');
  return await btn.evaluate((el) => el.classList.contains('hover-active'));
}

/** 模拟设备方向变化（注入 DeviceOrientationEvent） */
export async function simulateDeviceOrientation(page: Page, alpha: number, beta: number, gamma: number) {
  await page.evaluate(({ alpha, beta, gamma }) => {
    const event = new DeviceOrientationEvent('deviceorientation', {
      alpha,
      beta,
      gamma,
      absolute: false,
    });
    window.dispatchEvent(event);
  }, { alpha, beta, gamma });
  await page.waitForTimeout(100);
}

/** 等待页面加载完成（CameraView 渲染） */
export async function waitForAppReady(page: Page) {
  await page.goto('/');
  // 等待 AR 控制按钮出现，说明 CameraView 已渲染
  await expect(page.locator('.ar-controls, .controls-row, [class*="control"]').first()).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(500);
}
