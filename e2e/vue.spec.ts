import { test, expect } from '@playwright/test'

test('renders the chat interface', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.chat-area')).toBeVisible()
  await expect(page.locator('.tiptap[contenteditable="true"]')).toBeVisible()
})

test('accepts user input in the composer', async ({ page }) => {
  await page.goto('/')
  const editor = page.locator('.tiptap[contenteditable="true"]')
  await editor.click()
  await page.keyboard.type('请帮我设计一个注册页面')
  await expect(editor).toContainText('请帮我设计一个注册页面')
})
