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
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig, rspack } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginTailwindcss } from '@rsbuild/plugin-tailwindcss'

const web = path.dirname(fileURLToPath(import.meta.url))
const siteConfig = path.join(web, 'src/static-home/site-config.ts')

const prerender = process.env.HOME_PRERENDER === '1'

// Keep keys for the page and its closed dialogs, without shipping the console's dictionary.
const copyFiles = [
  'src/static-home/header.tsx',
  'src/components/layout/components/footer.tsx',
  'src/components/layout/components/public-footer.tsx',
  'src/components/floating-support/index.tsx',
  'src/components/theme-switch.tsx',
  'src/components/ui/dialog.tsx',
  'src/components/dialog.tsx',
  ...readdirSync(path.join(web, 'src/features/home/components'))
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => `src/features/home/components/${name}`),
]
const copy = copyFiles
  .map((name) => readFileSync(path.join(web, name), 'utf8'))
  .join('\n')
const dictionary = JSON.parse(
  readFileSync(path.join(web, 'src/i18n/locales/zh.json'), 'utf8')
).translation
const translations = Object.fromEntries(
  Object.entries(dictionary).filter(([key]) => copy.includes(key))
)

export default defineConfig({
  plugins: [pluginReact(), pluginTailwindcss({ optimize: false })],
  source: {
    entry: {
      index: prerender
        ? './src/static-home/render.tsx'
        : './src/static-home/index.tsx',
    },
    define: { HOME_TRANSLATIONS: JSON.stringify(translations) },
  },
  resolve: {
    alias: {
      '@': path.join(web, 'src'),
    },
  },
  tools: {
    rspack: {
      plugins: [
        // Replace the console modules before TypeScript resolves the @/ alias.
        new rspack.NormalModuleReplacementPlugin(
          /^@\/hooks\/use-(system-config|status)$/,
          siteConfig
        ),
        new rspack.NormalModuleReplacementPlugin(
          /^@tanstack\/react-router$/,
          path.join(web, 'src/static-home/link.tsx')
        ),
      ],
    },
  },
  html: {
    template: './src/static-home/index.html',
    favicon: './src/assets/brand/beiapi.svg',
  },
  server: { publicDir: false },
  output: {
    target: prerender ? 'node' : 'web',
    assetPrefix: '/',
    inlineStyles: !prerender,
    distPath: { root: prerender ? 'build/static-home/render' : 'build/static-home/client' },
    ...(prerender ? { filename: { js: 'index.mjs' }, minify: false } : {}),
  },
})
