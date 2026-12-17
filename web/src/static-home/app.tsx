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
import { PublicFooter } from '@/components/layout/components/public-footer'
import { publicNavigationContext } from '@/components/public-navigation'
import { ThemeProvider } from '@/context/theme-provider'
import { BeiAPIHome } from '@/features/home/components/beiapi-home'
import { CODEX_INSTALLATION_POSTER_URL } from '@/features/home/constants'

import { BookmarkProvider } from './bookmark-keeper'
import { Header } from './header'
import { Link } from './link'
import { beiapiOrigin, useSystemConfig } from './site-config'

const staticNavigation = {
  Link,
  go(href: string, replace?: boolean) {
    const destination = new URL(href, beiapiOrigin).href
    if (replace) window.location.replace(destination)
    else window.location.assign(destination)
  },
}

export function App() {
  const { systemName, logo } = useSystemConfig()
  return (
    <ThemeProvider>
      <publicNavigationContext.Provider value={staticNavigation}>
        <BookmarkProvider>
          <link
            rel='preload'
            as='image'
            href={CODEX_INSTALLATION_POSTER_URL}
            media='(min-width: 901px)'
          />
          <Header />
          <BeiAPIHome
            systemName={systemName}
            logo={logo}
            footer={<PublicFooter />}
          />
        </BookmarkProvider>
      </publicNavigationContext.Provider>
    </ThemeProvider>
  )
}
