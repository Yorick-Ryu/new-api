/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import assert from 'node:assert/strict'
import test from 'node:test'

import handler from '../src/static-home/downloads-worker.js'

const path = '/downloads/0.2.6/CodexBei_0.2.6_aarch64.dmg'
const url = 'https://codexbei.xiaobeiapi.com'
function fixture(overrides = {}) {
  const entries = new Map()
  const waits = []
  const calls = []
  const cache = {
    async match(req) {
      const stored = entries.get(req.url)
      if (!stored) return
      if (req.headers.get('range') === 'bytes=0-1') {
        return new Response('ab', {
          status: 206,
          headers: { 'Content-Range': 'bytes 0-1/3' },
        })
      }
      return stored.clone()
    },
    async put(req, res) {
      entries.set(req.url, res)
    },
  }
  globalThis.caches = { default: cache }
  const env = {
    RELEASES: {
      async fetch(req) {
        calls.push(req)
        return new Response(req.method === 'HEAD' ? null : 'abc', {
          headers: {
            'Cache-Control': 'public, max-age=31536000, immutable',
            ETag: '"v1"',
            'Content-Length': '3',
          },
          ...overrides,
        })
      },
    },
  }
  const ctx = { waitUntil: (p) => waits.push(p) }
  return {
    cache,
    entries,
    calls,
    async run(p = path, init = {}) {
      const res = await handler.fetch(new Request(url + p, init), env, ctx)
      await Promise.all(waits)
      return res
    },
  }
}

test('one upstream fetch for each immutable installer and version', async () => {
  const { run, calls } = fixture()
  for (const name of [
    path,
    path.replace('aarch64.dmg', 'x64-setup.exe'),
    path.replace('aarch64.dmg', 'x86_64-apple-darwin.app.tar.gz'),
    path.replaceAll('0.2.6', '0.2.7'),
  ]) {
    const cold = await run(name)
    assert.equal(cold.headers.get('x-codexbei-cache'), 'MISS')
    assert.equal(await cold.text(), 'abc')
    const warm = await run(name)
    assert.equal(warm.headers.get('x-codexbei-cache'), 'HIT')
    assert.equal(warm.headers.get('etag'), '"v1"')
    assert.equal(await warm.text(), 'abc')
  }
  assert.equal(calls.length, 4)
})
test('ranges can hit full objects, partial results never populate cache', async () => {
  const { run, entries, calls } = fixture()
  const opts = { headers: { range: 'bytes=0-1' } }
  await run(path, opts)
  assert.equal(entries.size, 0)
  await run()
  const range = await run(path, opts)
  assert.equal(range.status, 206)
  assert.equal(await range.text(), 'ab')
  assert.equal(calls.length, 2)
  for (const h of [
    { 'if-range': '"old"', range: 'bytes=0-1' },
    { 'if-none-match': '"v1"' },
    { range: 'bytes=1-2,4-5' },
  ]) {
    await run(path, { headers: h })
    for (const [key, value] of Object.entries(h)) {
      assert.equal(calls.at(-1).headers.get(key), value)
    }
  }
  assert.equal(calls.length, 5)
})
test('dynamic and private responses bypass cache', async () => {
  const { run, entries } = fixture()
  for (const p of [
    '/',
    '/downloads/latest/CodexBei_aarch64.dmg',
    '/mirror/arm64/ChatGPT_aarch64.dmg',
    `${path}.sig`,
    `${path}?v=1`,
    path.replace('0.2.6', '0.2.7'),
  ]) {
    await run(p)
  }
  assert.equal((await run(path, { method: 'HEAD' })).body, null)
  assert.equal((await run('/config/v1/resolve')).status, 404)
  assert.equal((await run(path, { method: 'POST' })).status, 405)
  assert.equal(entries.size, 0)
  for (const opts of [
    { status: 404 },
    { status: 503 },
    { status: 206 },
    { headers: { 'cache-control': 'private, no-store' } },
    { headers: { 'set-cookie': 'a=b' } },
  ]) {
    const f = fixture(opts)
    await f.run()
    assert.equal(f.entries.size, 0)
  }
})
test('cache read and write errors do not block delivery', async () => {
  const { run, cache } = fixture()
  cache.put = async () => {
    throw new Error('failure')
  }
  assert.equal(await (await run()).text(), 'abc')
  cache.match = async () => {
    throw new Error('failure')
  }
  assert.equal(await (await run()).text(), 'abc')
})
