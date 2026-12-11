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
const homepageMedia = new Set([
  '/beiapi-home/assets/3a3296fc7db30a31.png',
  '/beiapi-home/assets/3af3c5d013189f31.jpg',
])

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (!homepageMedia.has(pathname)) return env.ASSETS.fetch(request)
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      })
    }

    const key = pathname.slice(1)
    const object =
      request.method === 'HEAD'
        ? await env.HOMEPAGE_MEDIA.head(key)
        : await env.HOMEPAGE_MEDIA.get(key)
    if (!object) return new Response(null, { status: 404 })

    const headers = new Headers()
    object.writeHttpMetadata(headers)
    headers.set('ETag', object.httpEtag)
    headers.set('X-Content-Type-Options', 'nosniff')
    const validators = request.headers.get('If-None-Match')?.split(',')
    if (
      validators?.some(
        (value) =>
          value.trim() === '*' ||
          value.trim().replace(/^W\//, '') === object.httpEtag
      )
    ) {
      await object.body?.cancel()
      return new Response(null, { status: 304, headers })
    }

    headers.set('Content-Length', String(object.size))
    return new Response(object.body ?? null, { headers })
  },
}
