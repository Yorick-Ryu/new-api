import { afterEach, expect, test, vi } from 'vitest'

import { canPrefetch, installHomePrefetch } from '../prefetch'

const fast = { effectiveType: '4g', downlink: 8, rtt: 40, saveData: false }
const original = Object.getOwnPropertyDescriptor(navigator, 'connection')
let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  if (original) Object.defineProperty(navigator, 'connection', original)
  else Reflect.deleteProperty(navigator, 'connection')
  document
    .querySelectorAll('[data-test-intent],link[rel="prefetch"]')
    .forEach((el) => el.remove())
})
test('avoids weak, unknown, metered and high-latency networks', () => {
  expect(canPrefetch(fast)).toBe(true)
  for (const network of [
    undefined,
    {},
    { ...fast, downlink: 1.44 },
    { ...fast, rtt: 560 },
    { ...fast, effectiveType: '3g' },
    { ...fast, saveData: true },
  ]) {
    expect(canPrefetch(network)).toBe(false)
  }
})
function setup() {
  vi.useFakeTimers()
  const network = { ...fast }
  Object.defineProperty(navigator, 'connection', {
    value: network,
    configurable: true,
  })
  vi.stubGlobal('requestIdleCallback', (fn: () => void) =>
    window.setTimeout(fn, 50)
  )
  vi.stubGlobal('cancelIdleCallback', window.clearTimeout)
  const link = document.createElement('a')
  link.dataset.testIntent = ''
  link.href = '/plans'
  document.body.append(link)
  dispose = installHomePrefetch(['/static/entry.js'], {
    '/plans': ['/static/plans.css'],
    '/sign-in': ['/static/sign-in.js'],
  })
  return { link, network }
}
const hints = () =>
  Array.from(document.querySelectorAll('link[rel="prefetch"]'), (el) =>
    el.getAttribute('href')
  )
test('requires sustained intent and idle time, skips other pages and deduplicates', () => {
  const { link } = setup()
  expect(hints()).toEqual([])
  link.focus()
  vi.advanceTimersByTime(260)
  expect(hints()).toEqual([])
  link.blur()
  vi.advanceTimersByTime(100)
  expect(hints()).toEqual([])
  link.focus()
  vi.advanceTimersByTime(310)
  link.blur()
  link.focus()
  vi.advanceTimersByTime(500)
  expect(hints()).toEqual(['/static/plans.css', '/static/entry.js'])
})
test('skips external links and rechecks network quality at idle time', () => {
  const { link, network } = setup()
  link.href = 'https://example.org/plans'
  link.focus()
  vi.advanceTimersByTime(500)
  expect(hints()).toEqual([])
  link.blur()
  link.href = '/plans'
  link.focus()
  vi.advanceTimersByTime(260)
  network.saveData = true
  vi.advanceTimersByTime(100)
  expect(hints()).toEqual([])
})
