import { test, expect } from '@playwright/test'
import { waitForAppReady, openExampleDay } from './helpers'

test.describe('应用栏与日程', () => {
  test.beforeEach(async ({page}) => { await waitForAppReady(page) })

  test('应用栏默认显示，T 键可切换显隐', async ({page}) => {
    const dock = page.locator('.app-dock')
    await expect(dock).toBeVisible()
    await page.keyboard.press('t')
    await expect(dock).toBeHidden()
    await page.keyboard.press('t')
    await expect(dock).toBeVisible()
  })

  test('方向键定位日程，关闭后应用栏仍可使用', async ({page}) => {
    for (const key of ['ArrowRight','ArrowRight','ArrowUp']) await page.keyboard.press(key)
    await expect(page.locator('.agenda')).toContainText('今天暂无日程')
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('.agenda')).toBeHidden()
    await expect(page.locator('.app-dock')).toBeVisible()
  })

  test('本地查询显示时间和地点，重载不保存示例日程', async ({page}) => {
    await openExampleDay(page)
    await page.locator('.agenda-row').filter({hasText:'产品演示'}).click()
    const chat = page.locator('.agent-chat-panel')
    await expect(chat).toContainText('本地查询')
    await expect(chat).toContainText('16:00 开始 · 线上会议 · 30 分钟')
    await expect(page.locator('.side-panel-card')).toContainText('产品演示')
    await page.reload()
    await page.locator('.dock-icon').filter({hasText:'日程'}).click()
    await expect(page.locator('.agenda-row')).toHaveCount(0)
  })
})
