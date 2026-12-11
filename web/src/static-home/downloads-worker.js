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

export default {
  fetch(request, env) {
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

    return env.RELEASES.fetch(
      new Request(url, { method: request.method, headers, redirect: 'manual' })
    )
  },
}
