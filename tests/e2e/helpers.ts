import { expect, type Page } from '@playwright/test'

export async function waitForAppReady(page: Page) {
  await page.goto('/')
  await expect(page.locator('.ar-controls .hover-btn')).toBeVisible()
}

export async function openExampleDay(page: Page) {
  await page.locator('.dock-icon').filter({hasText:'日程'}).click()
  await page.getByRole('button', {name:'查看示例'}).click()
  await expect(page.locator('.agenda-row')).toHaveCount(3)
}

export async function pinSchedule(page: Page) {
  await openExampleDay(page)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  const card = page.locator('.side-panel-card.side-left')
  await expect(card).toContainText('AR 扫码联调')
  return card
}

export async function simulateDeviceOrientation(page: Page, alpha: number, beta: number, gamma: number) {
  await page.evaluate(angles => {
    window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', angles))
  }, {alpha, beta, gamma})
}
