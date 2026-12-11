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
import i18next from 'i18next'
import { createRoot } from 'react-dom/client'
import { initReactI18next } from 'react-i18next'

import { ThemeProvider } from '@/context/theme-provider'
import { BeiAPIHome } from '@/features/home/components/beiapi-home'
import zh from '@/i18n/locales/zh.json'

import '@/styles/index.css'

import { BookmarkProvider } from './bookmark-keeper'
import { Header } from './header'
import { homepageVideoUrl, installationGuideUrl } from './site-config'

await i18next.use(initReactI18next).init({
  lng: 'zhCN',
  resources: { zhCN: zh },
  interpolation: { escapeValue: false },
  keySeparator: false,
  nsSeparator: false,
})

const root = document.querySelector('#root')
if (!root) throw new Error('Missing homepage root')

createRoot(root).render(
  <ThemeProvider>
    <BookmarkProvider>
      <Header />
      <BeiAPIHome videoUrl={homepageVideoUrl} guideUrl={installationGuideUrl} />
    </BookmarkProvider>
  </ThemeProvider>
)
