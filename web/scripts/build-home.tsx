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
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

import { createInstance } from 'i18next'
import { JSDOM } from 'jsdom'
import postcss from 'postcss'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'

import { HomeHero } from '../src/features/home/components/home-hero'
import { ServiceDetails } from '../src/features/home/components/service-details'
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

// The build runs without a router, account or API. Only public links belong here.
const i18n = createInstance()
await i18n.init({ lng: 'cimode', resources: {}, nsSeparator: false })
const markup = renderToStaticMarkup(
  <I18nextProvider i18n={i18n}>
    <div id='home-shell' className='beiapi-home' translate='no'>
      <header className='early-header'>
        <a href='/'>
          <img width='28' height='28' src='/beiapi.svg' alt='' />
          __site__
        </a>
        <a className='btn btn-primary' href='/sign-in'>
          {i18n.t('Sign in')}
        </a>
      </header>
      <main className='hero'>
        <HomeHero systemName='__site__' signInLink={<a href='/sign-in' />} />
      </main>
      <dialog aria-labelledby='early-service-title'>
        <h2 id='early-service-title'>
          {i18n.t('Service scope and usage guidelines')}
        </h2>
        <ServiceDetails />
        <form method='dialog'>
          <button type='submit' className='btn btn-primary'>
            {i18n.t('Got it')}
          </button>
        </form>
      </dialog>
    </div>
  </I18nextProvider>
)
const { document } = new JSDOM(markup).window
const shell = document.querySelector('#home-shell')
if (!shell) throw new Error('Missing homepage hero')
const poster = readdirSync('dist/static/image').find((name) =>
  /^codexbei-poster\.[\da-f]+\.avif$/.test(name)
)
if (!poster) throw new Error('Homepage build is missing the AVIF poster')
const video = shell.querySelector('video')
const campus = shell.querySelectorAll('a[href="#campus-partner"]')
if (!video || !campus.length) throw new Error('Incomplete homepage hero')
video.poster = `/static/image/${poster}`
for (const link of campus) link.setAttribute('href', '/campus-partner')

// Keep the same mobile breakpoints and hero geometry as the interactive version.
const sheet = postcss.parse(readFileSync('src/styles/beiapi-home.css', 'utf8'))
sheet.walkComments((comment) => {
  comment.remove()
})
sheet.walkAtRules((rule) => {
  if (rule.name !== 'media' || !rule.params.includes('max-width')) rule.remove()
})
sheet.walkRules((rule) => {
  const selectors = rule.selectors.filter(
    (selector) =>
      !selector.replace(':not(:last-child)', '').includes(':') &&
      document.querySelector(selector.replace(/^\.dark /, ''))
  )
  if (!selectors.length) rule.remove()
  else rule.selectors = selectors
})
// Read the same compiled theme values as the app, including dark mode and
// saved presets. Do not maintain a second palette for the first frame.
const themeFile = readdirSync('dist/static/css').find((name) =>
  /^index\.[\da-f]+\.css$/.test(name)
)
if (!themeFile) throw new Error('Missing application stylesheet')
const appStyles = postcss.parse(
  readFileSync(`dist/static/css/${themeFile}`, 'utf8')
)
const theme = postcss.root()
const tokens = new Set(
  [...sheet.toString().matchAll(/var\((--[\w-]+)/g)].map((match) => match[1])
)
for (const name of [
  // Some presets alias the overview gradient to the chart palette.
  '--chart-1',
  '--chart-2',
  '--radius',
  '--text-sm',
  '--text-sm--line-height',
  '--font-body',
  '--font-ui-sans',
  '--font-public-sans',
  '--font-serif',
  'color-scheme',
  'font-feature-settings',
]) {
  tokens.add(name)
}
appStyles.walkRules((rule) => {
  if (!/^(:root|\.dark$|(?:\.dark )?\[data-theme-)/.test(rule.selector)) return
  const selected = rule.clone({ nodes: [] })
  for (const node of rule.nodes) {
    if (node.type === 'decl' && tokens.has(node.prop)) {
      selected.append(node.clone())
    }
  }
  if (selected.nodes.length) theme.append(selected)
})
appStyles.walkAtRules('font-face', (rule) => {
  theme.append(rule.clone())
})
const css = (
  theme.toString() +
  readFileSync('src/features/home/first-paint.css', 'utf8') +
  sheet.toString()
)
  .replaceAll(/\/\*[\s\S]*?\*\//g, '')
  .replaceAll(/\s+/g, ' ')

// Build just the visible strings from the same locale files. Use text nodes, never
// HTML from the browser's saved preferences. A shared cache needs only one document.
const languages = {
  zhCN: 'zh',
  zhTW: 'zh-TW',
  en: 'en',
  fr: 'fr',
  ru: 'ru',
  ja: 'ja',
  vi: 'vi',
}
// Only hint the selected language. English is bundled in the entry script.
const localeScripts: Record<string, string> = {}
for (const file of readdirSync('dist/static/js/async')) {
  const match = /^locale-([a-zA-Z]+)\.[\da-f]+\.js$/.exec(file)
  if (match && Object.hasOwn(languages, match[1])) {
    localeScripts[match[1]] = `/static/js/async/${file}`
  }
}
const strings: Record<string, Record<string, string>> = {}
for (const [locale, file] of Object.entries(languages)) {
  const dictionary = JSON.parse(
    readFileSync(`src/i18n/locales/${file}.json`, 'utf8')
  ).translation
  strings[locale] = { ...dictionary, __site__: resolveSiteName('', locale) }
}
const translations: Record<string, string[]> = {}
for (const locale of Object.keys(languages)) translations[locale] = []

function localizedNodes(root: Element) {
  const walker = root.ownerDocument.createTreeWalker(root, 4)
  const nodes: Node[] = []
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue?.trim()) nodes.push(walker.currentNode)
  }
  for (const el of root.querySelectorAll('[aria-label]')) {
    const label = el.getAttributeNode('aria-label')
    if (label) nodes.push(label)
  }
  return nodes
}
for (const node of localizedNodes(shell)) {
  const key = node.nodeValue ?? ''
  for (const [locale, dictionary] of Object.entries(strings)) {
    const value = dictionary[key.trim()]
    translations[locale].push(
      value ? key.replace(key.trim(), () => value) : key
    )
  }
  node.nodeValue = translations.zhCN.at(-1) ?? key
}
delete translations.zhCN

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

function activate(
  root: HTMLElement,
  labels: Record<string, string[]>,
  detect: typeof convertDetectedLanguage,
  nodes: typeof localizedNodes,
  scripts: Record<string, string>
) {
  let preferred = navigator.language
  try {
    preferred = localStorage.getItem('i18nextLng') || preferred
  } catch {}
  const lang = detect(preferred).split('-')[0]
  if (Object.hasOwn(scripts, lang)) {
    const hint = document.createElement('link')
    hint.rel = 'preload'
    hint.as = 'script'
    hint.fetchPriority = 'low'
    hint.href = scripts[lang]
    document.head.append(hint)
  }
  if (lang !== 'zhCN') {
    const values = Object.hasOwn(labels, lang) ? labels[lang] : labels.en
    nodes(root).forEach((node, i) => {
      node.nodeValue = values[i]
    })
  }
  const aff = new URLSearchParams(location.search).get('aff')
  if (aff) {
    root
      .querySelectorAll<HTMLAnchorElement>('a[href="/sign-in"]')
      .forEach((a) => {
        a.search = new URLSearchParams({ aff }).toString()
      })
  }
  // The regular dialog portal only exists once React mounts.
  const service = root.querySelector('button[aria-haspopup="dialog"]')
  const dialog = root.querySelector('dialog')
  service?.addEventListener('click', () => dialog?.showModal())
  // The support dialog loads its QR code on demand after React takes over.
  const consult = root.querySelector('.hero-consult-btn')
  consult?.addEventListener('click', () =>
    consult.setAttribute('aria-busy', 'true')
  )
  const video = root.querySelector('video')
  if (!video) return
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    '[data-start]'
  )) {
    button.addEventListener('click', () => {
      video.currentTime = Number(button.dataset.start)
      void video.play().catch(() => video.focus())
    })
  }
}
const labels = JSON.stringify(translations).replaceAll('<', '\\u003c')
const setupTheme = `(${applyPreferences.toString()})(${JSON.stringify(themeOptions)},${JSON.stringify(PRESET_DEFAULT_FONT)})`
const script = `(${activate.toString()})(document.querySelector("#home-shell"),${
  labels
},${convertDetectedLanguage.toString()},${localizedNodes.toString()},${JSON.stringify(localeScripts)})`
writeFileSync(
  'dist/home-shell.html',
  `<link rel="preload" as="image" fetchpriority="high" href="/static/image/${poster}"><style id="home-critical">${css}</style><script>${setupTheme}</script>${shell.outerHTML}<script>${
    script
  }</script>`
)
