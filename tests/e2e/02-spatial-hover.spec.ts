import { test, expect } from '@playwright/test'
import { waitForAppReady, pinSchedule, simulateDeviceOrientation } from './helpers'

test.describe('空间悬停', () => {
  test.beforeEach(async ({page}) => { await waitForAppReady(page) })

  test('键盘和触控共用一个开关', async ({page}) => {
    const button = page.locator('.hover-btn')
    await page.keyboard.press('h')
    await expect(button).toHaveAttribute('aria-pressed','true')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed','false')
  })

  test('第一帧建立参考，方向变化后响应，关闭后清除偏移', async ({page}) => {
    const card = await pinSchedule(page)
    await page.keyboard.press('h')
    await simulateDeviceOrientation(page,0,0,0)
    await expect(page.locator('.tracking-label')).toHaveText('3DoF')
    await expect(card).toHaveCSS('--roll','0.00deg')
    await simulateDeviceOrientation(page,12,5,4)
    await expect(card).not.toHaveCSS('--roll','0.00deg')
    await expect(card).not.toHaveCSS('--offset-x','0.00px')
    await expect(card).toBeInViewport()
    await page.keyboard.press('h')
    await expect(card).toHaveCSS('--roll','')
    await expect(card).toHaveCSS('--offset-x','')
  })

  test('方向数据停止后状态和卡片回退', async ({page}) => {
    const card = await pinSchedule(page)
    await page.keyboard.press('h')
    await simulateDeviceOrientation(page,10,5,2)
    const tracking = page.locator('.tracking-label')
    await expect(tracking).toHaveText('3DoF')
    await expect(tracking).toHaveText('等待方向数据')
    await expect(card).toHaveCSS('--held-x','')
    await expect(card).toBeVisible()
  })
})
