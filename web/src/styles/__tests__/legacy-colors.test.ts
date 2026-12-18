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
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { compile } from '@tailwindcss/node'
import postcss from 'postcss'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'

const styles = document.createElement('style')

beforeAll(async () => {
  // Tailwind generates the opaque fallback before minification. Exercise its
  // actual output, including our overrides, with color-mix unavailable.
  const base = resolve('src/styles')
  const app = await compile(readFileSync(resolve(base, 'app.css'), 'utf8'), {
    base,
    onDependency() {},
  })
  const css = postcss.parse(
    app.build([
      'bg-chart-4/10',
      'bg-info/10',
      'bg-destructive/10',
      'bg-primary/5',
      'data-pressed:bg-primary/10',
      'bg-primary',
    ])
  )
  // jsdom does not apply declarations inside cascade layers.
  css.walkAtRules('layer', (rule) => {
    if (rule.nodes) rule.replaceWith(...rule.nodes)
  })
  css.walkAtRules('supports', (rule) => {
    if (rule.nodes && rule.params.startsWith('not (color: color-mix(')) {
      rule.replaceWith(...rule.nodes)
    } else {
      rule.remove()
    }
  })
  styles.textContent = css.toString()
})

beforeEach(() => {
  document.head.append(styles)
})

afterEach(() => {
  styles.remove()
  document.documentElement.classList.remove('dark')
  document.body.removeAttribute('data-theme-preset')
})

it.each(['light', 'dark'])(
  'keeps navigation and table surfaces distinct from the text in %s mode without color-mix',
  (mode) => {
    document.documentElement.classList.toggle('dark', mode === 'dark')
    const root = getComputedStyle(document.documentElement)
    for (const name of ['--sidebar', '--table-header', '--table-disabled']) {
      expect(root.getPropertyValue(name)).toBeTruthy()
      expect(root.getPropertyValue(name)).not.toBe('var(--foreground)')
    }
    expect(root.getPropertyValue('--sidebar-accent')).toBe('var(--accent)')
  }
)

it('keeps preset cards and menus neutral without color-mix', () => {
  document.body.dataset.themePreset = 'rose-garden'
  const preset = getComputedStyle(document.body)
  for (const name of ['--card', '--popover', '--sidebar', '--muted']) {
    expect(preset.getPropertyValue(name)).not.toBe('var(--primary)')
  }
})

it.each(['bg-chart-4/10', 'bg-info/10', 'bg-destructive/10'])(
  'keeps %s translucent behind same-color icons and labels without color-mix',
  (tint) => {
    const icon = document.createElement('span')
    icon.className = tint
    document.body.append(icon)
    const background = getComputedStyle(icon).backgroundColor
    icon.remove()
    expect(background).toMatch(/^rgba\(\d+, \d+, \d+, 0\.1\)$/)
  }
)

it('honors the tint strength and state of pressed controls without color-mix', () => {
  const toggle = document.createElement('button')
  toggle.className = 'bg-primary/5 data-pressed:bg-primary/10'
  document.body.append(toggle)
  const idle = getComputedStyle(toggle).backgroundColor
  toggle.setAttribute('data-pressed', '')
  const pressed = getComputedStyle(toggle).backgroundColor
  toggle.className = 'bg-primary'
  const solid = getComputedStyle(toggle).backgroundColor
  toggle.remove()
  expect(idle).toMatch(/, 0\.05\)$/)
  expect(pressed).toMatch(/, 0\.1\)$/)
  expect(solid).toBe('var(--primary)')
})

it.each(['overview-subscription-surface', 'overview-setup-backdrop'])(
  'keeps the %s gradient subtle without color-mix',
  (surface) => {
    const panel = document.createElement('div')
    panel.className = surface
    document.body.append(panel)
    const gradient = getComputedStyle(panel).backgroundImage
    panel.remove()
    expect(gradient).toContain('gradient(')
    expect(gradient).not.toMatch(/color-mix\(|var\(|rgb\(/)
    expect(gradient).toMatch(/rgba\(.*?, 0\.1\d\)/)
  }
)
