import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import i18n from 'i18next'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { hydrateRoot } from 'react-dom/client'
import { initReactI18next, useTranslation } from 'react-i18next'

import { PublicFooter } from '@/components/layout/components/public-footer'
import { PublicHeader } from '@/components/layout/components/public-header'
import { ThemeProvider } from '@/context/theme-provider'
import { useSystemConfig } from '@/hooks/use-system-config'
import { bootstrapAuthentication } from '@/lib/auth-session'
import { subscribeAuthSessionEvents } from '@/lib/auth-session-sync'
import { DEFAULT_LOGO, resolveSiteName } from '@/lib/constants'
import { useAuthStore } from '@/stores/auth-store'

import '@/styles/home.css'

import { BeiAPIHome } from './components/beiapi-home'
import { installHomePrefetch } from './prefetch'

function requiredElement(id: string) {
  const element = document.querySelector<HTMLElement>(id)
  if (!element) throw new Error(`Missing homepage element ${id}`)
  return element
}
const root = requiredElement('#root')
const header = requiredElement('#home-header')
const config: {
  assets: string[]
  routes: Record<string, string[]>
  resources: Record<string, { translation: Record<string, string> }>
} = JSON.parse(requiredElement('#home-data').textContent || '{}')
const language = root.dataset.language || 'zhCN'
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

export function HomePage() {
  const { i18n } = useTranslation()
  const { systemName, logo } = useSystemConfig({ autoLoad: true })
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setReady(true)
    void bootstrapAuthentication()
    const dispose = installHomePrefetch(config.assets, config.routes)
    const unsubscribe = subscribeAuthSessionEvents((event) => {
      const sid = useAuthStore.getState().auth.session?.sid
      if (
        event.kind === 'authenticated'
          ? event.sid !== sid
          : event.sid === sid && !!sid
      ) {
        window.location.reload()
      }
    })
    return () => {
      unsubscribe()
      dispose()
    }
  }, [])
  useEffect(() => {
    if (!ready) return
    document.querySelector('#early-header')?.remove()
    root.dataset.ready = 'true'
    document.dispatchEvent(new Event('home-ready'))
    const pending = root.querySelector<HTMLButtonElement>('[data-home-pending]')
    pending?.removeAttribute('data-home-pending')
    pending?.click()
  }, [ready])
  return (
    <>
      <BeiAPIHome
        systemName={ready ? systemName : resolveSiteName('', i18n.language)}
        logo={ready ? logo : DEFAULT_LOGO}
        footer={ready ? <PublicFooter /> : null}
      />
      {ready && createPortal(<PublicHeader showDefaultsWhileLoading />, header)}
    </>
  )
}

void i18n
  .use(initReactI18next)
  .init({
    lng: language,
    resources: config.resources,
    fallbackLng: 'en',
    nsSeparator: false,
    interpolation: { escapeValue: false },
  })
  .then(() => {
    i18n.on('languageChanged', (lng) => {
      try {
        localStorage.setItem('i18nextLng', lng)
      } catch {
        /* Storage is optional. */
      }
    })
    hydrateRoot(
      root,
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <HomePage />
        </ThemeProvider>
      </QueryClientProvider>
    )
  })
