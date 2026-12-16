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
const entryPaths = new Set([
  '/',
  '/index.html',
  '/favicon.ico',
  '/downloads',
  '/mirror/manifest.json',
  '/mirror/arm64/ChatGPT_aarch64.dmg',
  '/mirror/x64/ChatGPT_x64.dmg',
])
const forwardedHeaders = ['range', 'if-range', 'if-none-match']

// Only these public, versioned paths have immutable bytes across releases.
const packagePath =
  /^\/downloads\/(\d+\.\d+\.\d+)\/CodexBei_\1_[A-Za-z0-9._-]+\.(?:dmg|exe|zip|tar\.gz)$/

/**
 * @param {Response} response
 * @param {'HIT' | 'MISS'} result
 */
function marked(response, result) {
  const headers = new Headers(response.headers)
  headers.set('X-CodexBei-Cache', result)
  return new Response(response.body, { status: response.status, headers })
}

export default {
  /**
   * @param {Request} request
   * @param {{ RELEASES: Fetcher }} env
   * @param {ExecutionContext} ctx
   */
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      })
    }

    const url = new URL(request.url)
    if (
      !entryPaths.has(url.pathname) &&
      !url.pathname.startsWith('/downloads/') &&
      !url.pathname.startsWith('/download-assets/')
    ) {
      return new Response(null, { status: 404 })
    }

    if (url.protocol === 'http:') {
      url.protocol = 'https:'
      return Response.redirect(url.href, 308)
    }

    const headers = new Headers()
    for (const name of forwardedHeaders) {
      const value = request.headers.get(name)
      if (value !== null) headers.set(name, value)
    }

    const upstream = new Request(url, {
      method: request.method,
      headers,
      redirect: 'manual',
    })
    // Delegate validators and unusual ranges to the existing R2 implementation.
    const range = headers.get('range')
    if (
      request.method !== 'GET' ||
      !packagePath.test(url.pathname) ||
      url.search ||
      headers.has('if-none-match') ||
      headers.has('if-range') ||
      (range !== null && !/^bytes=\d+-\d*$/.test(range))
    ) {
      return env.RELEASES.fetch(upstream)
    }

    const cache = caches.default
    try {
      const hit = await cache.match(upstream)
      if (hit && (range ? hit.status === 206 : hit.status === 200)) {
        return marked(hit, 'HIT')
      }
      if (hit?.body) ctx.waitUntil(hit.body.cancel())
    } catch {
      // Cache availability must not affect downloads.
      return env.RELEASES.fetch(upstream)
    }

    const response = await env.RELEASES.fetch(upstream)
    const policy = response.headers.get('cache-control') || ''
    if (
      range ||
      response.status !== 200 ||
      !response.body ||
      !/\bpublic\b/i.test(policy) ||
      !/\bimmutable\b/i.test(policy) ||
      /no-store|no-cache|private/i.test(policy) ||
      response.headers.has('set-cookie') ||
      response.headers.has('content-range') ||
      !response.headers.has('etag') ||
      !(Number(response.headers.get('content-length')) > 0)
    ) {
      return response
    }
    const copy = response.clone()
    ctx.waitUntil(
      cache.put(upstream, copy).catch(() => {
        // The original response is still streamed to the client.
      })
    )
    return marked(response, 'MISS')
  },
}
