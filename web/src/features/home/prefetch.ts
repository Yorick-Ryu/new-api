import type { i18n } from 'i18next'

export type HomeAssets = {
  assets: string[]
  routes: Record<string, string[]>
  locales: Record<string, string>
}

// Warm the HTTP cache without running application code. A low-priority fetch
// also works where the browser ignores speculative link hints on slow networks.
export function installHomePrefetch(
  { assets, routes, locales }: HomeAssets,
  translations: Pick<i18n, 'language' | 'on' | 'off'>,
  destination: Promise<'/dashboard' | '/sign-in' | undefined>
) {
  const started = new Set<string>()
  const queue = new Set<string>()
  let active = 0
  let disposed = false
  let accountRoute: string | undefined

  const pump = () => {
    if (disposed || document.hidden || !navigator.onLine) return
    for (const href of queue) {
      if (active >= 4) break
      queue.delete(href)
      started.add(href)
      active++
      void fetch(href, {
        cache: 'force-cache',
        mode: 'same-origin',
        priority: 'low',
      })
        .then((response) => {
          if (!response.ok) throw new Error('Asset unavailable')
          return response.blob()
        })
        .catch(() => {
          // The eventual navigation still owns retries and error handling.
          started.delete(href)
        })
        .finally(() => {
          active--
          pump()
        })
    }
  }

  function schedule(files: string[], first = false) {
    if (disposed) return
    const pending = first ? [...queue] : []
    if (first) queue.clear()
    for (const url of [...files, ...pending]) {
      if (!started.has(url)) queue.add(url)
    }
    pump()
  }

  function intent(event: Event) {
    const link =
      event.target instanceof Element ? event.target.closest('a[href]') : null
    if (
      !(link instanceof HTMLAnchorElement) ||
      link.origin !== location.origin ||
      link.target ||
      link.hasAttribute('download') ||
      !Object.hasOwn(routes, link.pathname)
    ) {
      return
    }
    let path = link.pathname
    if (path === '/dashboard' || path === '/sign-in') {
      if (!accountRoute) return
      path = accountRoute
    }
    schedule(routes[path], true)
  }

  const events = ['pointerover', 'focusin', 'pointerdown', 'click']
  for (const name of events) document.addEventListener(name, intent, true)
  document.addEventListener('visibilitychange', pump)
  window.addEventListener('online', pump)

  const languageChanged = (language: string) => {
    if (locales[language]) schedule([locales[language]], true)
  }
  translations.on('languageChanged', languageChanged)
  const locale = locales[translations.language]
  schedule(locale ? [locale, ...assets] : assets)
  // Reuse the homepage's session check. It never delays the common files.
  void destination.then((path) => {
    accountRoute = path
    if (path) schedule(routes[path] ?? [])
  })

  return () => {
    disposed = true
    translations.off('languageChanged', languageChanged)
    queue.clear()
    for (const name of events) document.removeEventListener(name, intent, true)
    document.removeEventListener('visibilitychange', pump)
    window.removeEventListener('online', pump)
  }
}
