import { test, expect } from '@playwright/test'

test.use({ channel: 'chrome' })
test.setTimeout(120000)

async function sendPrompt(page: import('@playwright/test').Page, text: string) {
  const editor = page.locator('.tiptap[contenteditable="true"]')
  for (let attempt = 0; attempt < 3; attempt++) {
    await editor.click()
    await page.waitForTimeout(200)
    try {
      await editor.fill(text)
    } catch {
      await page.keyboard.type(text)
    }
    await page.waitForTimeout(200)
    const val = await editor.innerText()
    if (val.includes('表单')) {
      await page.keyboard.press('Enter')
      return true
    }
    await page.waitForTimeout(500)
  }
  return false
}

test('deterministic streaming repro', async ({ page }) => {
  const allLogs: string[] = []
  page.on('console', (msg) => allLogs.push(`[${msg.type()}] ${msg.text()}`))
  page.on('pageerror', (err) => allLogs.push(`[pageerror] ${err.message}`))
  page.on('requestfailed', (r) => allLogs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`))
  page.on('request', (r) => {
    if (r.url().includes('/chat/completions')) allLogs.push(`[request] ${r.method()} ${r.url()}`)
  })
  page.on('response', (r) => {
    if (r.url().includes('/chat/completions')) allLogs.push(`[response] ${r.status()}`)
  })

  await page.goto('/')
  const sent = await sendPrompt(page, '请生成一个餐厅预订表单')
  console.log('=== sent:', sent)
  if (!sent) return

  const container = page.locator('.schema-render-container').first()
  try {
    await container.waitFor({ state: 'visible', timeout: 30000 })
  } catch {
    console.log('=== NO CONTAINER ===')
    const chatText = await page.locator('.chat-area').innerText()
    console.log('CHAT TEXT:', chatText.slice(0, 2000))
    allLogs.forEach((l) => console.log(l))
    return
  }
  await page.waitForTimeout(5000)

  const inputs = page.locator('.schema-render-container input')
  const icount = await inputs.count()
  console.log('=== input count:', icount)
  if (icount === 0) {
    const html = await container.innerHTML()
    console.log('=== CONTAINER HTML:', html.slice(0, 2000))
  } else {
    await inputs.first().click()
    await page.keyboard.type('张三')
    await page.waitForTimeout(1200)
    const bodyText = await page.locator('body').innerText()
    console.log('=== body has "state is not defined":', bodyText.includes('state is not defined'))
    console.log('=== body has "执行报错":', bodyText.includes('执行报错'))
  }

  console.log('=== ALL LOGS ===')
  allLogs.forEach((l) => console.log(l))
  console.log('=== END ===')
  const bad = allLogs.filter((l) => l.includes('state is not defined') || l.includes('[XFCATCH]'))
  expect(bad.length).toBe(0)
})
