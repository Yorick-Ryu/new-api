import { createInstance } from 'i18next'
import { afterEach, expect, test, vi } from 'vitest'

import { installHomePrefetch } from '../prefetch'

const files = {
  assets: [
    '/static/app.js',
    '/static/app.css',
    '/static/react.js',
    '/static/ui.js',
  ],
  locales: { zhCN: '/static/zh.js', ja: '/static/ja.js' },
  routes: {
    '/sign-in': ['/static/login.js'],
    '/dashboard': ['/static/dashboard.js'],
    '/plans': ['/static/plans.js', '/static/app.css'],
    '/pricing': ['/static/pricing.js', '/static/app.js'],
    '/about': ['/static/about.js'],
  },
}
const original = Object.getOwnPropertyDescriptor(navigator, 'connection')
let dispose: (() => void) | undefined
const request = vi.fn<typeof fetch>()
const urls = () => request.mock.calls.map(([url]) => url)
function start(
  language = 'zhCN',
  path: '/dashboard' | '/sign-in' | null = '/sign-in'
) {
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('requestIdleCallback', undefined)
  const translations = createInstance()
  translations.language = language
  dispose = installHomePrefetch(
    files,
    translations,
    Promise.resolve(path ?? undefined)
  )
  return translations
}
function link(href: string) {
  const el = document.createElement('a')
  el.href = href
  el.dataset.testIntent = ''
  document.body.append(el)
  return el
}

afterEach(() => {
  dispose?.()
  request.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (original) Object.defineProperty(navigator, 'connection', original)
  else Reflect.deleteProperty(navigator, 'connection')
  document.querySelectorAll('[data-test-intent]').forEach((el) => el.remove())
})

test.each([
  undefined,
  { effectiveType: '3g', downlink: 1.44, rtt: 560 },
  { saveData: true },
])(
  'warms direct clicks without hover or a network threshold (%j)',
  async (connection) => {
    Object.defineProperty(navigator, 'connection', {
      value: connection,
      configurable: true,
    })
    request.mockImplementation(async () => new Response('asset'))
    start()
    expect(urls()).toHaveLength(4)
    await vi.waitFor(() => expect(urls()).toContain('/static/login.js'))
    expect(urls()).toEqual([
      '/static/zh.js',
      ...files.assets,
      '/static/login.js',
    ])
    for (const [, options] of request.mock.calls) {
      expect(options).toMatchObject({
        cache: 'force-cache',
        mode: 'same-origin',
        priority: 'low',
      })
    }
  }
)

test('warms the dashboard for returning users and skips locale downloads for English', async () => {
  request.mockImplementation(async () => new Response('asset'))
  start('en', '/dashboard')
  await vi.waitFor(() =>
    expect(urls()).toEqual([...files.assets, '/static/dashboard.js'])
  )
})

test('warms only common files when the session is unknown and follows language changes', async () => {
  request.mockImplementation(async () => new Response('asset'))
  const translations = start('en', null)
  await translations.init({ lng: 'en', resources: {} })
  await translations.changeLanguage('ja')
  await vi.waitFor(() =>
    expect(urls()).toEqual([...files.assets, '/static/ja.js'])
  )
})

test('queues while offline and cancels pending work on disposal', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  request.mockImplementation(async () => new Response('asset'))
  start()
  await Promise.resolve()
  expect(urls()).toHaveLength(0)
  online.mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  expect(urls()).toHaveLength(4)
  dispose?.()
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(urls()).toHaveLength(4)
})

test.each(['pointerover', 'pointerdown', 'focusin', 'click'])(
  'moves the intended page to the front on %s without delaying navigation',
  async (name) => {
    let release = () => {}
    request.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          release = () => resolve(new Response('ok'))
        })
    )
    start()
    const el = link('/pricing?from=home')
    const event = new Event(name, { bubbles: true, cancelable: true })
    el.dispatchEvent(event)
    el.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(urls()).toHaveLength(4)
    release()
    await vi.waitFor(() => expect(urls()[4]).toBe('/static/pricing.js'))
    expect(new Set(urls()).size).toBe(urls().length)
  }
)

test('pauses when hidden and skips external, download, unlisted or new-window links', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  request.mockImplementation(async () => new Response('asset'))
  start()
  expect(urls()).toHaveLength(0)
  const download = link('/pricing')
  download.download = 'catalog'
  const tab = link('/about')
  tab.target = '_blank'
  for (const el of [
    download,
    tab,
    link('https://example.org/about'),
    link('/api/status'),
  ]) {
    el.focus()
  }
  hidden.mockReturnValue(false)
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.waitFor(() => expect(urls()).toHaveLength(6))
  expect(urls()).not.toContain('/static/pricing.js')
  expect(urls()).not.toContain('/static/about.js')
  dispose?.()
  link('/about').focus()
  expect(urls()).toHaveLength(6)
})

test('recovers from a failed background request on intent without executing any script', async () => {
  request.mockImplementation(async (url) => {
    if (url === '/static/login.js') throw new Error('offline')
    return new Response('asset')
  })
  start()
  await vi.waitFor(() => expect(urls()).toHaveLength(6))
  link('/sign-in').focus()
  expect(urls().filter((url) => url === '/static/login.js')).toHaveLength(2)
  expect(document.querySelector('script[src^="/static/"]')).toBeNull()
})
