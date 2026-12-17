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
import { readFileSync, writeFileSync } from 'node:fs'

import { renderToString } from 'react-dom/server'

import { App } from './app'
import { ready } from './i18n'

async function generatePage() {
  await ready
  const file = 'build/static-home/client/index.html'
  const template = readFileSync(file, 'utf8')
  const content = renderToString(<App />)
  const placeholder = '<div id="root"></div>'
  if (
    !template.includes(placeholder) ||
    !content.includes('id="hero-title"') ||
    !content.includes('https://www.beiapi.top/sign-in') ||
    !content.includes('href="https://www.beiapi.top/plans"') ||
    !content.includes(
      'href="https://www.beiapi.top/campus-partner#campus-rules"'
    ) ||
    !content.includes('https://codexbei.xiaobeiapi.com/downloads/') ||
    !content.includes('小北科研API') ||
    !content.includes('开始使用') ||
    !content.includes('preload="none"') ||
    !content.includes('.avif') ||
    template.includes('rel="stylesheet"')
  ) {
    throw new Error('Static homepage markup missing')
  }
  writeFileSync(
    file,
    template.replace(placeholder, () => `<div id="root">${content}</div>`)
  )
}
void generatePage()
