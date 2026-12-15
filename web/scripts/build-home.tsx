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
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'

import { createInstance } from 'i18next'
import { JSDOM } from 'jsdom'
import { renderToString } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'

import { StandaloneHome } from '../src/features/home/components/beiapi-home'
import { convertDetectedLanguage } from '../src/i18n/languages'
import { resolveSiteName } from '../src/lib/constants'
import {
  THEME_PRESET_VALUES,
  THEME_FONT_VALUES,
  THEME_RADIUS_VALUES,
  THEME_SCALE_VALUES,
  PRESET_DEFAULT_FONT,
} from '../src/lib/theme-customization'
import { THEME_STORAGE_KEYS } from '../src/lib/theme-storage'

const preferences = {
  preset: [...THEME_PRESET_VALUES],
  font: [...THEME_FONT_VALUES],
  radius: [...THEME_RADIUS_VALUES],
  scale: [...THEME_SCALE_VALUES],
}
const themeOptions = Object.entries(preferences).map(([axis, values]) => ({
  axis,
  values,
  key: THEME_STORAGE_KEYS[axis as keyof typeof preferences],
}))
function applyPreferences(
  options: typeof themeOptions,
  defaults: Record<string, string | undefined>
) {
  try {
    for (const { axis, key, values } of options) {
      const value = localStorage.getItem(key)
      if (
        value &&
        value !== 'default' &&
        (values as string[]).includes(value)
      ) {
        document.body.setAttribute(`data-theme-${axis}`, value)
      }
    }
    const data = document.body.dataset
    data.themeFont ??= defaults[data.themePreset ?? ''] ?? 'system'
  } catch {
    // Blocked storage uses the default theme.
  }
}

// Keep the same public component tree at build time and during hydration.
// Neither rendering this page nor extracting labels needs the application router.
const i18n = createInstance()
await i18n.init({ lng: 'cimode', resources: {}, nsSeparator: false })
const markup = renderToString(
  <I18nextProvider i18n={i18n}>
    <StandaloneHome systemName='__site__' logo='' />
  </I18nextProvider>
)
const shell = new JSDOM(readFileSync('dist/home.html', 'utf8'))
const { document } = shell.window
const root = document.querySelector<HTMLElement>('#root')
if (!root) throw new Error('Homepage template has no root')
root.innerHTML = markup
const video = root.querySelector('video')
const image = root.querySelector<HTMLImageElement>('.tutorial-brand-logo')
if (!video || !image) throw new Error('Incomplete homepage assets')
function asset(folder: string, pattern: RegExp) {
  const file = readdirSync(`dist/static/${folder}`).find((name) =>
    pattern.test(name)
  )
  if (!file) throw new Error(`Missing homepage asset ${pattern}`)
  return `/static/${folder}/${file}`
}
const poster = asset('image', /^codexbei-poster\.[\da-f]+\.avif$/)
video.poster = poster
image.src = asset('svg', /^codexbei\.[\da-f]+\.svg$/)
root.querySelectorAll('link[rel=preload]').forEach((link) => link.remove())
// A single small critical stylesheet avoids another high-latency round trip.
const stylesheet = document.querySelector<HTMLLinkElement>(
  'link[rel=stylesheet]'
)
if (!stylesheet) throw new Error('Missing homepage styles')
const style = document.createElement('style')
style.textContent = readFileSync(
  `dist${stylesheet.getAttribute('href')}`,
  'utf8'
)
stylesheet.replaceWith(style)
const hint = document.createElement('link')
hint.rel = 'preload'
hint.setAttribute('as', 'image')
hint.href = poster
hint.setAttribute('fetchpriority', 'high')
document.head.querySelector('meta[charset]')?.after(hint)
// Only include strings used by the homepage and its shared menus and dialogs.
const files = [
  'features/home/components/{beiapi-home,home-hero,installation-video,research-hub,service-details}.tsx',
  'components/layout/components/{public-header,footer,public-footer}.tsx',
  'components/{language-switcher,theme-switch,notification-popover,notification-button,profile-dropdown,sign-out-dialog,dialog,confirm-dialog,rich-content,html-content}.tsx',
  'components/ui/{dialog,markdown}.tsx',
  'components/floating-support/index.tsx',
  'hooks/{use-top-nav-links,use-user-display}.ts',
  'features/system-update/*.{ts,tsx}',
]
const sources = files
  .flatMap((pattern) => [...new Bun.Glob(pattern).scanSync('src')])
  .map((file) => readFileSync(`src/${file}`, 'utf8'))
  .join('\n')
const languages = {
  zhCN: 'zh',
  zhTW: 'zh-TW',
  en: 'en',
  fr: 'fr',
  ru: 'ru',
  ja: 'ja',
  vi: 'vi',
}
const resources: Record<string, { translation: Record<string, string> }> = {}
const keys = new Set(
  [...sources.matchAll(/(['"])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) =>
    m[2].replaceAll("\\'", "'")
  )
)
function localizedNodes(root: Element) {
  const walker = root.ownerDocument.createTreeWalker(root, 4)
  const nodes: Node[] = []
  while (walker.nextNode()) {
    if (
      walker.currentNode.parentElement?.tagName !== 'SCRIPT' &&
      walker.currentNode.nodeValue?.trim()
    ) {
      nodes.push(walker.currentNode)
    }
  }
  for (const el of root.querySelectorAll('[aria-label]')) {
    const label = el.getAttributeNode('aria-label')
    if (label) nodes.push(label)
  }
  return nodes
}
const nodes = localizedNodes(root)
const source = nodes.map((node) => node.nodeValue?.trim() ?? '')
for (const key of source) keys.add(key)
for (const [locale, file] of Object.entries(languages)) {
  const all = JSON.parse(
    readFileSync(`src/i18n/locales/${file}.json`, 'utf8')
  ).translation
  const translation: Record<string, string> = {
    __site__: resolveSiteName('', locale),
  }
  for (const key of keys) {
    if (Object.hasOwn(all, key) && all[key] !== key) translation[key] = all[key]
  }
  resources[locale] = { translation }
}
const positions: Record<number, string> = {}
for (const [index, key] of source.entries()) {
  const value = resources.zhCN.translation[key] || key
  if (
    !Object.values(resources).some((bundle) =>
      Object.hasOwn(bundle.translation, key)
    )
  ) {
    continue
  }
  positions[index] = key
  nodes[index].nodeValue = value
}
const app = new JSDOM(readFileSync('dist/index.html', 'utf8')).window.document
const assets = [...app.querySelectorAll('script[src],link[rel=stylesheet]')]
  .map((el) => el.getAttribute('src') || el.getAttribute('href'))
  .filter((url): url is string => !!url?.startsWith('/static/'))
  .sort((a, b) => statSync(`dist${b}`).size - statSync(`dist${a}`).size)
// Only warm the selected language. English is already in the application entry.
const locales: Record<string, string> = {}
for (const file of readdirSync('dist/static/js/async')) {
  const match = /^locale-([a-zA-Z]+)\.[\da-f]+\.js$/.exec(file)
  if (match && Object.hasOwn(languages, match[1])) {
    locales[match[1]] = `/static/js/async/${file}`
  }
}
const routes: Record<string, string[]> = JSON.parse(
  readFileSync('dist/home-routes.json', 'utf8')
)
// Keep large optional libraries (e.g. pricing charts) out of speculative traffic.
for (const [route, files] of Object.entries(routes)) {
  const required = route === '/dashboard' || route === '/sign-in'
  routes[route] = files.filter(
    (file) =>
      !assets.includes(file) &&
      (required || statSync(`dist${file}`).size < 300_000)
  )
}
// Missing route files would silently leave the most common direct clicks cold.
for (const path of ['/sign-in', '/dashboard']) {
  if (!routes[path]?.length) {
    throw new Error(`Missing homepage prefetch assets for ${path}`)
  }
}
const data = document.createElement('script')
data.id = 'home-data'
data.type = 'application/json'
data.textContent = JSON.stringify({
  resources,
  assets,
  routes,
  locales,
}).replaceAll('<', '\\u003c')
document.body.append(data)

function activate(
  detect: typeof convertDetectedLanguage,
  readNodes: typeof localizedNodes,
  positions: Record<number, string>
) {
  const root = document.querySelector<HTMLElement>('#root')
  if (!root) return
  let lang = navigator.language
  const aff = new URLSearchParams(location.search).get('aff')?.trim()
  try {
    if (aff) localStorage.setItem('aff', aff)
    lang = localStorage.getItem('i18nextLng') || lang
  } catch {
    /* Preferences are optional. */
  }
  const code = detect(lang).split('-')[0]
  // Simplified Chinese is already in the HTML. Leave its data for the client
  // to parse once, with no DOM walk on the common cold-start path.
  if (code !== 'zhCN') {
    const { resources } = JSON.parse(
      document.querySelector('#home-data')?.textContent || '{}'
    )
    const language = Object.hasOwn(resources, code) ? code : 'en'
    root.dataset.language = language
    const nodes = readNodes(root)
    const dictionary = resources[language].translation
    for (const [index, key] of Object.entries(positions)) {
      nodes[Number(index)].nodeValue = dictionary[key] || key
    }
  }
  function early(event: MouseEvent) {
    if (root.dataset.ready || !(event.target instanceof Element)) return
    const link = event.target.closest('a')
    if (aff && link?.getAttribute('href') === '/sign-in') {
      link.search = new URLSearchParams({ aff }).toString()
    }
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.start) {
      const video = root.querySelector('video')
      if (!video) return
      video.currentTime = Number(button.dataset.start)
      void video.play().catch(() => video.focus())
      return
    }
    root
      .querySelector('[data-home-pending]')
      ?.removeAttribute('data-home-pending')
    button.dataset.homePending = ''
  }
  root.addEventListener('click', early)
  document.addEventListener(
    'home-ready',
    () => root.removeEventListener('click', early),
    { once: true }
  )
}
const setup = document.createElement('script')
setup.textContent = `(${applyPreferences.toString()})(${JSON.stringify(
  themeOptions
)},${JSON.stringify(PRESET_DEFAULT_FONT)})`
document.body.prepend(setup)
const boot = document.createElement('script')
boot.textContent = `(${activate.toString()})(${convertDetectedLanguage.toString()},${localizedNodes.toString()},${JSON.stringify(
  positions
).replaceAll('<', '\\u003c')})`
document.body.append(boot)
writeFileSync('dist/home.html', shell.serialize())
