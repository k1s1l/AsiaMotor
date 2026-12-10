// Tests of the form endpoint's delivery: e-mail and Telegram channels. Run: npm run test:server
import { test } from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../src/data/catalog.json' with { type: 'json' }
import { handle, telegramText, type Env } from './handler.ts'

const product = catalog.products.find((p) => p.qty > 0 && !['kuzov', 'optyka'].includes(p.cat))!
let ipSeq = 0
const ip = () => `10.0.0.${++ipSeq}`

function req(kind: string, body: Record<string, unknown>) {
  return new Request(`https://shop.test/api/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://shop.test' },
    body: JSON.stringify({ elapsed: 5000, ...body }),
  })
}

const order = { name: 'Олена <b>', phone: '067 123 45 67', method: 'np', city: 'Запоріжжя', branch: '№ 5', payment: 'cod', items: [{ id: product.id, qty: 1 }] }

/** replaces fetch for one test; records the calls and answers with the given statuses by host */
function mockFetch(status: { mail?: number; telegram?: number }) {
  const calls: { url: string; body: any }[] = []
  const real = globalThis.fetch
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url)
    calls.push({ url: u, body: JSON.parse(String(init?.body ?? '{}')) })
    const code = u.includes('telegram') ? (status.telegram ?? 200) : (status.mail ?? 200)
    return new Response('{}', { status: code })
  }) as typeof fetch
  return { calls, restore: () => (globalThis.fetch = real) }
}

const TG: Env = { TELEGRAM_BOT_TOKEN: 'T', TELEGRAM_CHAT_ID: '111,222', TELEGRAM_API_URL: 'https://telegram.test' }
const MAIL: Env = { MAIL_API_KEY: 'K', MAIL_FROM: 'Shop <a@b.cd>', MAIL_TO: 'x@y.zz', MAIL_API_URL: 'https://mail.test' }

test('order goes to every Telegram chat when only Telegram is set', async () => {
  const m = mockFetch({})
  try {
    const res = await handle(req('order', order), TG, 'order', ip())
    assert.equal(res.status, 200)
    const tg = m.calls.filter((c) => c.url.includes('telegram'))
    assert.deepEqual(tg.map((c) => c.body.chat_id), ['111', '222'])
    assert.equal(tg[0].url, 'https://telegram.test/botT/sendMessage')
    assert.equal(tg[0].body.parse_mode, 'HTML')
    assert.match(tg[0].body.text, /Олена &lt;b&gt;/)
    assert.match(tg[0].body.text, new RegExp(product.code))
  } finally {
    m.restore()
  }
})

test('a failing channel does not lose the order if the other one works', async () => {
  const m = mockFetch({ mail: 500 })
  try {
    const res = await handle(req('callback', { phone: '0671234567' }), { ...MAIL, ...TG }, 'callback', ip())
    assert.equal(res.status, 200)
  } finally {
    m.restore()
  }
})

test('error when every channel fails', async () => {
  const m = mockFetch({ mail: 500, telegram: 400 })
  try {
    const res = await handle(req('callback', { phone: '0671234567' }), { ...MAIL, ...TG }, 'callback', ip())
    assert.equal(res.status, 502)
  } finally {
    m.restore()
  }
})

test('503 when nothing is configured', async () => {
  const res = await handle(req('callback', { phone: '0671234567' }), {}, 'callback', ip())
  assert.equal(res.status, 503)
})

test('long orders are cut by whole lines under the Telegram limit', () => {
  const rows = Array.from({ length: 200 }, (_, i) => [`Деталь ${i} <x>`, 'A1', 'C1', '1', '10 грн', '10 грн'])
  const text = telegramText({ id: 'AM-1', subject: 'Замовлення', rows: [['Імʼя', 'Тест']], table: { head: [], rows, total: '2000 грн' } })
  assert.ok(text.length <= 4096)
  assert.match(text, /Повний список/)
  assert.equal((text.match(/<b>/g) ?? []).length, (text.match(/<\/b>/g) ?? []).length)
})
