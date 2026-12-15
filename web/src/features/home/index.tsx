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
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { PublicFooter } from '@/components/layout/components/public-footer'
import { RichContent } from '@/components/rich-content'
import { useTheme } from '@/context/theme-provider'
import { useSystemConfig } from '@/hooks/use-system-config'
import { isLikelyHtml } from '@/lib/content-format'

import '@/styles/beiapi-home.css'
import '@/styles/research-hub.css'

import { BeiAPIHome } from './components/beiapi-home'
import { useHomePageContent } from './hooks'
import { dismissHomeShell } from './startup'

function CustomHomeFrame({ src }: { src: string }) {
  const { i18n, t } = useTranslation()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const { resolvedTheme } = useTheme()

  const syncIframePreferences = useCallback(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { themeMode: resolvedTheme },
        '*'
      )
      iframeRef.current?.contentWindow?.postMessage(
        { lang: i18n.language },
        '*'
      )
    } catch {
      // Cross-origin frames may reject access while navigating.
    }
  }, [i18n.language, resolvedTheme])

  useEffect(() => {
    syncIframePreferences()
  }, [syncIframePreferences])

  /*
   allow-top-navigation-by-user-activation: the custom home page URL is
   admin-configured (trusted); this lets its target="_top" nav/menu links
   navigate the top-level window on user click. The default sandbox blocks
   this on desktop, while some mobile browsers allow it via allow-popups,
   causing inconsistent behavior. This token only permits user-activated
   top-level navigation and does NOT grant same-origin access.
  */
  return (
    <iframe
      ref={iframeRef}
      src={src}
      className='h-screen w-full border-none'
      title={t('Custom Home Page')}
      sandbox='allow-forms allow-popups allow-popups-to-escape-sandbox allow-scripts allow-top-navigation-by-user-activation'
      onLoad={syncIframePreferences}
    />
  )
}

export function Home() {
  const { t } = useTranslation()
  const { systemName, logo } = useSystemConfig()
  const { content, isLoaded, isUrl } = useHomePageContent()

  useLayoutEffect(() => {
    if (!isLoaded) return
    const shell = document.querySelector('#home-shell')
    if (!shell) return

    const video = shell.querySelector('video')
    const dialog = shell.querySelector('dialog')
    const showPage = () => {
      // Finish any interaction that began while the route was downloading.
      if (dialog?.open || (video && !video.paused && !video.ended)) return
      const hero = document.querySelector<HTMLElement>('#root .hero')
      hero?.setAttribute('data-prerendered', '')
      const player = hero?.querySelector('video')
      if (player && video?.currentTime && !video.ended) {
        player.currentTime = video.currentTime
      }
      const consult = shell.querySelector('.hero-consult-btn[aria-busy=true]')
      dismissHomeShell()
      if (consult) {
        hero?.querySelector<HTMLButtonElement>('.hero-consult-btn')?.click()
      }
    }
    video?.addEventListener('pause', showPage)
    dialog?.addEventListener('close', showPage)
    showPage()
    return () => {
      video?.removeEventListener('pause', showPage)
      dialog?.removeEventListener('close', showPage)
    }
  }, [isLoaded])

  if (!isLoaded) {
    return (
      <PublicLayout showMainContainer={false}>
        <main className='flex min-h-screen items-center justify-center'>
          <div className='text-muted-foreground'>{t('Loading...')}</div>
        </main>
      </PublicLayout>
    )
  }

  if (content) {
    if (isUrl) {
      return (
        <PublicLayout showMainContainer={false}>
          <CustomHomeFrame src={content} />
        </PublicLayout>
      )
    }

    const contentIsHtml = isLikelyHtml(content)

    if (contentIsHtml) {
      return (
        <PublicLayout showMainContainer={false}>
          <RichContent
            mode='html'
            htmlVariant='isolated'
            content={content}
            className='custom-home-content'
          />
        </PublicLayout>
      )
    }

    return (
      <PublicLayout>
        <div className='mx-auto max-w-6xl px-4 py-8'>
          <RichContent
            mode='markdown'
            content={content}
            className='custom-home-content'
          />
        </div>
      </PublicLayout>
    )
  }

  return (
    <PublicLayout showMainContainer={false}>
      <BeiAPIHome
        systemName={systemName}
        logo={logo}
        footer={<PublicFooter />}
      />
    </PublicLayout>
  )
}
