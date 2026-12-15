import { test, expect } from '@playwright/test'
import { waitForAppReady, pinSchedule } from './helpers'

test.describe('侧边面板', () => {
  test.beforeEach(async ({page}) => { await waitForAppReady(page) })

  test('初始状态显示方向键，悬停默认关闭', async ({page}) => {
    await expect(page.locator('.controls-dpad button')).toHaveCount(5)
    await expect(page.locator('.hover-btn')).toHaveAttribute('aria-pressed','false')
  })

  test('通过日程固定到侧边，展开并返回', async ({page}) => {
    const card = await pinSchedule(page)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowUp')
    await expect(card).toHaveClass(/sp-expanded/)
    await expect(page.locator('.hover-btn')).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expect(card).not.toHaveClass(/sp-expanded/)
  })

  test('切换可见性后不丢失已固定内容', async ({page}) => {
    const card = await pinSchedule(page)
    await page.keyboard.press('s')
    await expect(page.locator('.side-panel-overlay')).toHaveCSS('opacity','0')
    await page.keyboard.press('s')
    await expect(page.locator('.side-panel-overlay')).toHaveCSS('opacity','1')
    await expect(card).toContainText('实验室')
  })
})
