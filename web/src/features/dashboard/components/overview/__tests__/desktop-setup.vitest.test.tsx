import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
// @vitest-environment happy-dom
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AxiosRequestConfig } from 'axios'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'

import type { ApiKey } from '@/features/keys/types'
import { api } from '@/lib/api'

import { DesktopSetupDialog } from '../desktop-setup-dialog'

const i18n = createInstance()
await i18n.init({ lng: 'en', resources: { en: { translation: {} } } })
const originalAdapter = api.defaults.adapter
const clients: QueryClient[] = []
afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  api.defaults.adapter = originalAdapter
  vi.unstubAllEnvs()
})

function requests(
  options: {
    groups?: string[]
    groupsFail?: boolean
    claudeModels?: Record<string, string[] | Promise<string[]>>
    codexModels?: Record<string, string[] | Promise<string[]>>
    models?: string[]
    creationFails?: boolean
    keyFails?: boolean
    modelsFail?: boolean
    keys?: Partial<ApiKey>[]
    keysFail?: boolean
    groupUpdateFails?: boolean
    keyPages?: Partial<ApiKey>[][]
  } = {}
) {
  const storedKeys: Partial<ApiKey>[] = [...(options.keys ?? [])]
  const calls: AxiosRequestConfig[] = []
  const launch = vi
    .spyOn(window.location, 'assign')
    .mockImplementation(() => {})
  api.defaults.adapter = async (config) => {
    calls.push(config)
    let data: unknown
    if (config.url === '/api/user/models') {
      if (config.params.client_version === 'claude') {
        data = {
          data: (
            (await options.claudeModels?.[config.params.group]) ?? [
              config.params.group === 'claude'
                ? 'claude-opus-test'
                : 'claude-sonnet-test',
            ]
          ).map((id) => ({ id })),
          has_more: false,
        }
      } else {
        expect(config.params).toEqual({
          group: expect.any(String),
          client_version: 'codexbei',
          purpose: 'desktop_setup',
        })
        data = options.modelsFail
          ? { success: false }
          : {
              models: (
                (await options.codexModels?.[config.params.group]) ??
                (config.params.group === 'default'
                  ? (options.models ?? [
                      'gpt-6-astra',
                      'gpt-5.6-terra',
                      'gpt-5.6-sol',
                    ])
                  : [])
              ).map((slug) => ({
                slug,
                visibility: slug.startsWith('codex-auto-') ? 'hide' : 'list',
                supported_in_api: true,
              })),
            }
      }
    } else if (config.url === '/api/user/self/groups') {
      data = {
        success: !options.groupsFail,
        data: Object.fromEntries(
          (options.groups ?? ['default', 'claude', 'claude-kiro']).map(
            (name) => [name, { desc: name, ratio: 1 }]
          )
        ),
      }
    } else if (config.url?.startsWith('/api/token/?')) {
      const page = Number(
        new URL(config.url, 'http://localhost').searchParams.get('p')
      )
      const items = options.keyPages
        ? (options.keyPages[page - 1] ?? [])
        : storedKeys
      data = {
        success: !options.keysFail,
        data: {
          items,
          total: options.keyPages
            ? options.keyPages.flat().length
            : storedKeys.length,
          page,
          page_size: 100,
        },
      }
    } else if (config.url === '/api/token/73/group') {
      data = options.groupUpdateFails
        ? { success: false, message: 'Group is unavailable' }
        : { success: true, data: { ...selectedKey, group: 'default' } }
    } else if (config.url === '/api/token/') {
      data = { success: !options.creationFails, data: { id: 42 } }
      if (!options.creationFails) {
        storedKeys.push({
          id: 42,
          status: 1,
          group: JSON.parse(config.data).group,
          expired_time: -1,
          unlimited_quota: true,
          model_limits_enabled: false,
        })
      }
    } else if (/^\/api\/token\/\d+\/key$/.test(config.url ?? '')) {
      data = {
        success: !options.keyFails,
        data: { key: 'fixture-not-a-real-credential' },
      }
    } else throw new Error('Unexpected request')
    return { config, status: 200, statusText: 'OK', headers: {}, data }
  }
  return { calls, launch }
}

function renderDialog(
  downloads: { label: string; url: string }[] | undefined = undefined,
  showDownloads = false,
  baseUrl = 'https://api.beiapi.cn/v1',
  selectedKey?: ApiKey
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  clients.push(client)
  const onConfirmed = vi.fn()
  const content = (open: boolean) => (
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <DesktopSetupDialog
          open={open}
          onOpenChange={() => {}}
          onConfirmed={onConfirmed}
          userId={7}
          hasCredits
          downloads={downloads}
          showDownloads={showDownloads}
          baseUrl={baseUrl}
          selectedKey={selectedKey}
        />
      </I18nextProvider>
    </QueryClientProvider>
  )
  const view = render(content(true))
  return {
    onConfirmed,
    close: () => view.rerender(content(false)),
    reopen: () => view.rerender(content(true)),
  }
}

const selectedKey: ApiKey = {
  id: 73,
  name: 'Existing API key',
  key: 'masked',
  status: 1,
  group: 'auto',
  auto_groups: ['team', 'default'],
  expired_time: -1,
  remain_quota: 0,
  used_quota: 0,
  unlimited_quota: true,
  created_time: 0,
  accessed_time: 0,
  model_limits_enabled: true,
  model_limits: 'gpt-5.6-terra,claude-sonnet-4-6',
  allow_ips: '',
  cross_group_retry: false,
  allow_user_quota_query: false,
}

it('launches with the model chosen from the selected key’s allowed models', async () => {
  const { calls, launch } = requests({
    models: ['gpt-5.6-terra'],
    claudeModels: {
      team: ['claude-opus-4-7', 'claude-haiku-4-5'],
      default: ['claude-sonnet-4-6'],
    },
  })
  renderDialog(undefined, false, undefined, {
    ...selectedKey,
    model_limits: `${selectedKey.model_limits},claude-opus-4-7`,
  })
  expect(
    within(screen.getByRole('group', { name: 'Group' })).getByText('auto')
  ).toBeTruthy()
  await within(screen.getByRole('combobox', { name: 'Model' })).findByText(
    'gpt-5.6-terra'
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Agent' }))
  await user.click(await screen.findByRole('option', { name: 'Claude Code' }))
  const model = screen.getByRole('combobox', { name: 'Model' })
  await within(model).findByText('claude-opus-4-7')
  expect(model).toBeEnabled()
  await user.click(model)
  expect(
    await screen.findByRole('option', { name: 'claude-opus-4-7' })
  ).toBeVisible()
  expect(
    screen.queryByRole('option', { name: 'claude-haiku-4-5' })
  ).not.toBeInTheDocument()
  await user.click(screen.getByRole('option', { name: 'claude-sonnet-4-6' }))
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  const link = new URL(launch.mock.calls[0][0].toString())
  expect(link.pathname).toBe('/claude')
  expect(link.searchParams.get('model')).toBe('claude-sonnet-4-6')
  expect(link.searchParams.get('api_key')).toBe(
    'sk-fixture-not-a-real-credential'
  )
  expect(
    calls
      .filter((call) => call.url?.startsWith('/api/token/'))
      .map((call) => call.url)
  ).toEqual(['/api/token/73/key'])
})

it('disables setup when the selected key has no allowed model for the agent', async () => {
  const { calls } = requests()
  renderDialog(undefined, false, undefined, {
    ...selectedKey,
    group: 'default',
    model_limits: 'claude-sonnet-4-6',
  })
  await screen.findByText('No models available')
  expect(screen.getByRole('combobox', { name: 'Model' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'One-click setup' })).toBeDisabled()
  expect(calls.some((call) => call.url?.startsWith('/api/token/'))).toBe(false)
})

it.each([false, true])(
  'saves the selected key group before launch and handles failure=%s',
  async (groupUpdateFails) => {
    const { calls, launch } = requests({ groupUpdateFails })
    renderDialog(undefined, false, undefined, selectedKey)
    await within(screen.getByRole('combobox', { name: 'Model' })).findByText(
      'gpt-5.6-terra'
    )
    const user = userEvent.setup()
    const picker = within(screen.getByRole('group', { name: 'Group' }))
    await user.click(picker.getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: /default/ }))
    expect(calls.some((call) => call.method === 'patch')).toBe(false)
    const submit = screen.getByRole('button', { name: 'One-click setup' })
    await waitFor(() => expect(submit).toBeEnabled())
    await user.click(submit)
    if (groupUpdateFails) {
      await screen.findByRole('alert')
      expect(launch).not.toHaveBeenCalled()
    } else {
      await waitFor(() => expect(launch).toHaveBeenCalledOnce())
    }
    const update = calls.find((call) => call.url === '/api/token/73/group')
    expect(JSON.parse(update?.data)).toEqual({ group: 'default' })
  }
)

it.each([false, true])(
  'offers installers after launch when the browser loses focus: %s',
  async (losesFocus) => {
    requests()
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    const timers = vi.spyOn(window, 'setTimeout')
    renderDialog(undefined, false, undefined, selectedKey)
    await within(screen.getByRole('combobox', { name: 'Model' })).findByText(
      'gpt-5.6-terra'
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'One-click setup' })
    )
    const download = await screen.findByRole('button', {
      name: 'Download CodexBei',
    })
    const fallback = timers.mock.calls.find(([, delay]) => delay === 1800)
    if (!fallback) throw new Error('Download fallback did not start')
    if (losesFocus) {
      const clear = vi.spyOn(window, 'clearTimeout')
      window.dispatchEvent(new Event('blur'))
      const timer = timers.mock.results[timers.mock.calls.indexOf(fallback)]
      expect(clear).toHaveBeenCalledWith(timer.value)
      await userEvent.click(download)
    } else {
      await act(async () => {
        if (typeof fallback[0] === 'function') fallback[0]()
      })
    }
    await screen.findByRole('dialog', { name: 'Download CodexBei' })
    expect(
      screen.getByRole('link', { name: 'macOS Apple Silicon' })
    ).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    await screen.findByRole('combobox', { name: 'Agent' })
  }
)

it('opens without a key and selects the first available model in the default group', async () => {
  const { calls } = requests()
  renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  expect(screen.getByRole('combobox', { name: 'Model' }).textContent).toBe(
    'gpt-6-astra'
  )
  expect(screen.getByRole('combobox', { name: 'Agent' }).textContent).toContain(
    'ChatGPT'
  )
  expect(
    screen
      .getByRole('combobox', { name: 'Agent' })
      .querySelector('svg[aria-hidden="true"]')
  ).not.toBeNull()
  await userEvent.click(screen.getByRole('combobox', { name: 'Agent' }))
  expect(
    (await screen.findByRole('option', { name: /Claude Code/ })).getAttribute(
      'aria-disabled'
    )
  ).not.toBe('true')
  await userEvent.keyboard('{Escape}')
  expect(calls.every((call) => call.method === 'get')).toBe(true)
  expect(screen.queryByRole('button', { name: 'Create API Key' })).toBeNull()
})

it('creates a default group key only on confirmation and passes the selected model and preset with the connection', async () => {
  const { calls, launch } = requests()
  renderDialog([], false, 'https://gateway.example.com/api/v1')
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Model' }))
  await user.click(await screen.findByRole('option', { name: 'gpt-5.6-terra' }))
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  const created = calls.find((call) => call.url === '/api/token/')
  expect(JSON.parse(String(created?.data))).toMatchObject({
    name: 'CodexBei-ChatGPT',
    group: 'default',
    unlimited_quota: true,
    cross_group_retry: false,
  })
  const link = new URL(String(launch.mock.calls[0][0]))
  expect(link.protocol).toBe('codexbei:')
  expect(Object.fromEntries(link.searchParams)).toEqual({
    base_url: 'https://gateway.example.com/api/v1',
    api_key: 'sk-fixture-not-a-real-credential',
    model: 'gpt-5.6-terra',
    preset: 'codexbei-v1',
  })
  expect(document.body.textContent).not.toContain(
    'fixture-not-a-real-credential'
  )
  expect(document.querySelector('a[href*="api_key="]')).toBeNull()
})

it('retries key retrieval using the already created token', async () => {
  const options = { keyFails: true }
  const { calls, launch } = requests(options)
  renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await screen.findByRole('alert')
  options.keyFails = false
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  expect(calls.filter((call) => call.url === '/api/token/')).toHaveLength(1)
})

it('does not fetch a key or launch when creation fails', async () => {
  const { calls, launch } = requests({ creationFails: true })
  renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Setup failed. Please retry.'
  )
  expect(calls.some((call) => call.url?.endsWith('/key'))).toBe(false)
  expect(launch).not.toHaveBeenCalled()
})

it('does not offer a fabricated model when the group has no available models', async () => {
  const { calls } = requests({ models: [] })
  renderDialog()
  await screen.findByText('No models available')
  expect(
    (
      screen.getByRole('button', {
        name: 'One-click setup',
      }) as HTMLButtonElement
    ).disabled
  ).toBe(true)
  expect(calls.every((call) => call.method === 'get')).toBe(true)
})

it('allows a failed model list to be reloaded before enabling setup', async () => {
  const options = { modelsFail: true, models: ['gpt-5.6-terra'] }
  requests(options)
  renderDialog()
  await screen.findByRole('alert')
  expect(
    (
      screen.getByRole('button', {
        name: 'One-click setup',
      }) as HTMLButtonElement
    ).disabled
  ).toBe(true)
  options.modelsFail = false
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  expect(screen.getByRole('combobox', { name: 'Model' }).textContent).toBe(
    'gpt-5.6-terra'
  )
})

it('does not launch after the user closes the dialog while credentials are loading', async () => {
  const { launch } = requests()
  const adapter = api.defaults.adapter
  let release: (() => void) | undefined
  let keyRequested = false
  api.defaults.adapter = async (config) => {
    if (config.url?.endsWith('/key')) {
      keyRequested = true
      await new Promise<void>((resolve) => {
        release = resolve
      })
    }
    if (typeof adapter !== 'function') throw new Error('Missing test adapter')
    return adapter(config)
  }
  const view = renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(keyRequested).toBe(true))
  view.close()
  release?.()
  await waitFor(() => expect(clients[0].isMutating()).toBe(0))
  expect(launch).not.toHaveBeenCalled()
})

it('marks completion only after the user confirms finishing in the app', async () => {
  requests()
  const { onConfirmed } = renderDialog([
    { label: 'Windows x64', url: 'https://example.com/CodexBei.exe' },
  ])
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  expect(
    screen.queryByRole('button', {
      name: 'I have finished setup on this device',
    })
  ).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  await screen.findByRole('status')
  expect(onConfirmed).not.toHaveBeenCalled()
  const button = screen.getByRole('button', {
    name: 'I have finished setup on this device',
  })
  button.focus()
  await userEvent.keyboard('{Enter}')
  expect(onConfirmed).toHaveBeenCalledOnce()
  expect(
    screen.queryByRole('link', { name: 'Windows x64', hidden: true })
  ).toBeNull()
  expect(screen.queryByText('Download CodexBei')).toBeNull()
})

it('opens download links immediately from the download step without creating a key', async () => {
  const { calls } = requests()
  renderDialog(
    [{ label: 'Windows x64', url: 'https://example.com/CodexBei.exe' }],
    true
  )
  await screen.findByRole('link', { name: 'Windows x64' })
  expect(
    screen.getByRole('link', { name: 'Windows x64' }).getAttribute('href')
  ).toBe('https://example.com/CodexBei.exe')
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(screen.queryByRole('button', { name: 'One-click setup' })).toBeNull()
  expect(calls).toHaveLength(0)
})

it('uses stable latest-version links for all CodexBei installers when download URLs are not configured', async () => {
  for (const name of [
    'VITE_SETUP_WINDOWS_X64_URL',
    'VITE_SETUP_WINDOWS_ARM64_URL',
    'VITE_SETUP_MAC_ARM64_URL',
    'VITE_SETUP_MAC_X64_URL',
  ]) {
    vi.stubEnv(name, '')
  }
  const { calls } = requests()
  renderDialog(undefined, true)
  const expected = [
    ['Windows x64', 'CodexBei_x64-setup.exe'],
    ['Windows ARM64', 'CodexBei_arm64-setup.exe'],
    ['macOS Apple Silicon', 'CodexBei_aarch64.dmg'],
    ['macOS Intel', 'CodexBei_x64.dmg'],
  ]
  for (const [label, file] of expected) {
    const link = screen.getByRole('link', { name: label })
    expect(link.getAttribute('href')).toBe(
      `https://codexbei.xiaobeiapi.com/downloads/latest/${file}`
    )
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  }
  expect(screen.queryByText('Installers are not published yet.')).toBeNull()
  expect(calls).toHaveLength(0)
})

it('uses a configured HTTPS installer URL and excludes unsafe overrides', () => {
  vi.stubEnv(
    'VITE_SETUP_WINDOWS_X64_URL',
    'https://downloads.example.com/setup.exe'
  )
  vi.stubEnv('VITE_SETUP_MAC_X64_URL', 'http://downloads.example.com/setup.dmg')
  requests()
  renderDialog(undefined, true)
  expect(
    screen.getByRole('link', { name: 'Windows x64' }).getAttribute('href')
  ).toBe('https://downloads.example.com/setup.exe')
  expect(screen.queryByRole('link', { name: 'macOS Intel' })).toBeNull()
})

it('defaults to the first catalog model and preserves a manual selection', async () => {
  requests({ models: ['gpt-6.2-astra', 'gpt-6-astra'] })
  renderDialog()
  const model = screen.getByRole('combobox', { name: 'Model' })

  await waitFor(() => expect(model.textContent).toBe('gpt-6.2-astra'))
  await userEvent.click(model)
  await userEvent.click(
    await screen.findByRole('option', { name: 'gpt-6-astra' })
  )

  expect(model.textContent).toBe('gpt-6-astra')
})

it('preserves the dedicated Codex catalog order and hides automatic models', async () => {
  requests({
    models: [
      'gpt-6-astra',
      'codex-auto-hidden',
      'gpt-5.6-terra',
      'gpt-5.6-sol',
    ],
  })
  renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  const select = screen.getByRole('combobox', {
    name: 'Model',
  })
  await userEvent.click(select)
  expect(
    (await screen.findAllByRole('option')).map((option) => option.textContent)
  ).toEqual(['gpt-6-astra', 'gpt-5.6-terra', 'gpt-5.6-sol'])
})

it.each([
  '',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://[::1]:3000',
  'http://api.example.com',
  'http://localhost.example.com',
  'http://192.168.1.2',
])(
  'rejects missing or HTTP gateway %s before creating a key',
  async (baseUrl) => {
    const { calls, launch } = requests()
    renderDialog([], false, baseUrl)
    await waitFor(() =>
      expect(
        (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
          .disabled
      ).toBe(false)
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'One-click setup' })
    )
    expect((await screen.findByRole('alert')).textContent).toBe(
      'HTTPS gateway address is not configured.'
    )
    expect(calls.every((call) => call.method === 'get')).toBe(true)
    expect(launch).not.toHaveBeenCalled()
  }
)

it('embeds accessible agent and model selectors in the Chinese sentence', async () => {
  const { default: zh } = await import('@/i18n/locales/zh.json')
  i18n.addResourceBundle('zh', 'translation', zh.translation)
  await i18n.changeLanguage('zh')
  try {
    requests()
    renderDialog()
    await waitFor(() =>
      expect(
        (screen.getByRole('combobox', { name: '模型' }) as HTMLButtonElement)
          .disabled
      ).toBe(false)
    )
    const sentence = screen.getByRole('group', {
      name: '选择要在 CodexBei 中配置的 Agent 和模型。',
    })
    expect(sentence.textContent).toContain('我想在')
    expect(sentence.textContent).toContain('中使用')
    expect(screen.queryByText('Agent')).toBeNull()
    expect(screen.queryByText('模型')).toBeNull()
    const agent = screen.getByRole('combobox', { name: '工具' })
    const model = screen.getByRole('combobox', { name: '模型' })
    agent.focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(model)
    await userEvent.click(model)
    await userEvent.click(
      await screen.findByRole('option', { name: 'gpt-5.6-terra' })
    )
    expect(screen.getByRole('combobox', { name: '模型' }).textContent).toBe(
      'gpt-5.6-terra'
    )
  } finally {
    await i18n.changeLanguage('en')
  }
})

it('reuses an enabled unexpired default group key that allows the selected model', async () => {
  const { calls, launch } = requests({
    keys: [
      {
        id: 17,
        status: 1,
        group: 'default',
        expired_time: Math.floor(Date.now() / 1000) + 3600,
        unlimited_quota: false,
        remain_quota: 50,
        model_limits_enabled: true,
        model_limits: 'gpt-6-astra,gpt-5.6-sol',
      },
    ],
  })
  renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  expect(calls.some((call) => call.url === '/api/token/17/key')).toBe(true)
  expect(calls.some((call) => call.url === '/api/token/')).toBe(false)
})

it('checks subsequent pages and skips keys that cannot be used by the desktop', async () => {
  const eligible = {
    status: 1,
    group: 'default',
    expired_time: -1,
    unlimited_quota: true,
    model_limits_enabled: false,
  }
  const { calls, launch } = requests({
    keyPages: [
      [
        { id: 1, ...eligible, status: 2 },
        { id: 2, ...eligible, expired_time: 1 },
        { id: 3, ...eligible, unlimited_quota: false, remain_quota: 0 },
        { id: 4, ...eligible, group: 'auto' },
        { id: 5, ...eligible, allow_ips: '127.0.0.1' },
        {
          id: 6,
          ...eligible,
          model_limits_enabled: true,
          model_limits: 'gpt-5.6-sol',
        },
      ],
      [{ id: 18, ...eligible }],
    ],
  })
  renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  expect(calls.some((call) => call.url === '/api/token/18/key')).toBe(true)
  expect(calls.some((call) => call.url === '/api/token/')).toBe(false)
})

it('does not create a key when checking existing keys fails', async () => {
  const { calls, launch } = requests({ keysFail: true })
  renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  await screen.findByRole('alert')
  expect(calls.some((call) => call.url === '/api/token/')).toBe(false)
  expect(launch).not.toHaveBeenCalled()
})

it('rechecks model restrictions after changing the selected model', async () => {
  const { calls, launch } = requests({
    keys: [
      {
        id: 19,
        status: 1,
        group: 'default',
        expired_time: -1,
        unlimited_quota: true,
        model_limits_enabled: true,
        model_limits: 'gpt-6-astra',
      },
    ],
  })
  renderDialog()
  await waitFor(() =>
    expect(
      (screen.getByRole('combobox', { name: 'Model' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  await userEvent.click(screen.getByRole('combobox', { name: 'Model' }))
  await userEvent.click(
    await screen.findByRole('option', { name: 'gpt-5.6-terra' })
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledTimes(2))
  expect(calls.filter((call) => call.url === '/api/token/')).toHaveLength(1)
  expect(calls.some((call) => call.url === '/api/token/42/key')).toBe(true)
})

it('opens a themed model menu with keyboard selection and explains automatic key preparation', async () => {
  requests()
  renderDialog()
  await waitFor(() =>
    expect(
      screen.getByRole('combobox', { name: 'Model' }).textContent
    ).toContain('gpt-6-astra')
  )
  const model = screen.getByRole('combobox', { name: 'Model' })
  expect(model.tagName).toBe('BUTTON')
  expect(
    screen.getByText(
      'An API key is configured for your selection and created automatically if no suitable key is available.'
    )
  ).toBeTruthy()
  model.focus()
  await userEvent.keyboard('{ArrowDown}')
  expect(await screen.findByRole('listbox')).toBeTruthy()
  expect(model.getAttribute('aria-expanded')).toBe('true')
  await userEvent.keyboard('{End}{Enter}')
  await waitFor(() =>
    expect(
      screen.getByRole('combobox', { name: 'Model' }).textContent
    ).toContain('gpt-5.6-sol')
  )
  expect(
    screen
      .getByRole('combobox', { name: 'Model' })
      .getAttribute('aria-expanded')
  ).toBe('false')
  expect(document.activeElement).toBe(
    screen.getByRole('combobox', { name: 'Model' })
  )
})

it('keeps mobile menus outside the scrolling dialog and supports long model names', async () => {
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
    const media = matchMedia(query)
    Object.defineProperty(media, 'matches', {
      value: query === '(max-width: 640px)',
      configurable: true,
    })
    return media
  })
  const longModel =
    'model-with-a-very-long-name-for-responsive-layout-verification-2026'
  requests({ models: ['gpt-6-astra', longModel] })
  renderDialog()
  const trigger = screen.getByRole('combobox', { name: 'Model' })
  await waitFor(() =>
    expect((trigger as HTMLButtonElement).disabled).toBe(false)
  )
  await userEvent.click(trigger)
  const menu = await screen.findByRole('listbox')
  expect(menu.closest('[role="dialog"]')).toBeNull()
  await userEvent.click(screen.getByRole('option', { name: longModel }))
  expect(screen.getByRole('combobox', { name: 'Model' }).textContent).toBe(
    longModel
  )
  expect(screen.getByRole('combobox', { name: 'Model' }).title).toBe(longModel)
})

it('lays out the setup sentence directly without an extra card or inset padding', async () => {
  requests()
  renderDialog()
  const row = screen.getByRole('group', {
    name: 'Choose an agent and model for CodexBei.',
  })
  expect(row.classList.contains('flex-wrap')).toBe(true)
  expect(
    [...row.classList].filter((name) =>
      /^(?:.*:)?(?:bg-|border(?:-|$)|rounded-|p[xytrbl]?-)/.test(name)
    )
  ).toEqual([])
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Model' }).textContent).toBe(
      'gpt-6-astra'
    )
  )
})

it('uses matching compact spacing for both selectors and their menu rows', async () => {
  requests()
  renderDialog()
  const model = screen.getByRole('combobox', { name: 'Model' })
  await waitFor(() => expect((model as HTMLButtonElement).disabled).toBe(false))
  for (const name of ['Agent', 'Model']) {
    const trigger = screen.getByRole('combobox', { name })
    expect(trigger.classList.contains('data-[size=default]:h-9')).toBe(true)
    expect(trigger.classList.contains('px-2.5')).toBe(true)
    expect(trigger.classList.contains('py-1.5')).toBe(true)
    await userEvent.click(trigger)
    const options = await screen.findAllByRole('option')
    for (const option of options) {
      expect(option.classList.contains('min-h-8')).toBe(true)
      expect(option.classList.contains('pl-2.5')).toBe(true)
    }
    await userEvent.keyboard('{Escape}')
  }
})

it('emphasizes Apple Silicon and Windows x64 while showing other architectures directly in a compact row', () => {
  requests()
  renderDialog(undefined, true)
  const otherArchitectures = screen.getByRole('group', {
    name: 'Other architectures',
  })
  expect(
    within(otherArchitectures).getByText('Other architectures:')
  ).toBeTruthy()
  expect(otherArchitectures.classList.contains('flex-wrap')).toBe(true)
  expect(
    otherArchitectures.querySelector('details, summary, button')
  ).toBeNull()
  for (const label of ['macOS Apple Silicon', 'Windows x64']) {
    const link = screen.getByRole('link', { name: label })
    expect(link.textContent).toBe('Download')
    expect(otherArchitectures.contains(link)).toBe(false)
  }
  for (const label of ['macOS Intel', 'Windows ARM64']) {
    const link = within(otherArchitectures).getByRole('link', { name: label })
    expect(link.getAttribute('href')).toMatch(/^https:/)
  }
})

it('shows the unpublished message when no installer is available', () => {
  requests()
  renderDialog([], true)
  expect(screen.getByText('Installers are not published yet.')).toBeTruthy()
  expect(screen.queryByRole('link')).toBeNull()
  expect(screen.queryByText('Other architectures')).toBeNull()
})

it('uses matching typography and section spacing for setup guidance and the launch status', async () => {
  requests()
  renderDialog()
  await waitFor(() =>
    expect(
      (
        screen.getByRole('button', {
          name: 'One-click setup',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false)
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  const status = await screen.findByRole('status')
  const download = within(status).getByRole('link', {
    name: 'Download and install',
  })
  expect(download.getAttribute('href')).toBe('https://codexbei.xiaobeiapi.com/')
  expect(download.getAttribute('target')).toBe('_blank')
  expect(download.getAttribute('rel')).toContain('noopener')
  expect(status.textContent).toBe(
    'Trying to open CodexBei. Didn’t open? Download and install it, then click “One-click setup”.'
  )
  const guidance = screen.getByText(
    'An API key is configured for your selection and created automatically if no suitable key is available.'
  )
  for (const text of [guidance, status]) {
    for (const style of [
      'text-xs',
      'text-muted-foreground',
      'leading-relaxed',
    ]) {
      expect(text.classList.contains(style)).toBe(true)
    }
  }
  // Guidance and its inline feedback form one section in the dialog grid.
  expect(status.parentElement).toBe(guidance.parentElement?.parentElement)
  expect(status.parentElement?.classList.contains('gap-5')).toBe(true)
})

it('Claude setup requires a permitted group and creates CodexBei-CC with that group', async () => {
  const { calls, launch } = requests()
  renderDialog()
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Agent' }))
  await user.click(await screen.findByRole('option', { name: 'Claude Code' }))
  await waitFor(() =>
    expect(
      within(screen.getByRole('group', { name: 'Group' }))
        .getByRole('combobox')
        .hasAttribute('disabled')
    ).toBe(false)
  )
  await user.click(
    within(screen.getByRole('group', { name: 'Group' })).getByRole('combobox')
  )
  expect(screen.queryByRole('option', { name: /default/ })).toBeNull()
  await user.click(await screen.findByRole('option', { name: /claude-kiro/ }))
  await waitFor(() =>
    expect(
      screen.getByRole('combobox', { name: 'Model' }).textContent
    ).toContain('claude-sonnet-test')
  )
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  const created = calls.find((call) => call.url === '/api/token/')
  expect(JSON.parse(String(created?.data))).toMatchObject({
    name: 'CodexBei-CC',
    group: 'claude-kiro',
    cross_group_retry: false,
  })
  const link = new URL(String(launch.mock.calls[0][0]))
  expect(link.pathname).toBe('/claude')
  expect(link.searchParams.get('preset')).toBe('claude-v1')
  expect(link.searchParams.get('base_url')).toBe('https://api.beiapi.cn')
  expect(link.searchParams.get('model')).toBe('claude-sonnet-test')
})

it('Claude setup reuses only a usable key from the selected group', async () => {
  const usable = {
    status: 1,
    expired_time: -1,
    unlimited_quota: true,
    model_limits_enabled: false,
  }
  const { calls, launch } = requests({
    keys: [
      { ...usable, id: 11, group: 'default' },
      { ...usable, id: 12, group: 'claude-kiro' },
      { ...usable, id: 13, group: 'claude' },
    ],
  })
  renderDialog()
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Agent' }))
  await user.click(await screen.findByRole('option', { name: 'Claude Code' }))
  await waitFor(() =>
    expect(
      within(screen.getByRole('group', { name: 'Group' }))
        .getByRole('combobox')
        .hasAttribute('disabled')
    ).toBe(false)
  )
  await user.click(
    within(screen.getByRole('group', { name: 'Group' })).getByRole('combobox')
  )
  await user.click(await screen.findByRole('option', { name: /^claude 1x/ }))
  await waitFor(() =>
    expect(
      screen.getByRole('combobox', { name: 'Model' }).textContent
    ).toContain('claude-opus-test')
  )
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  expect(calls.some((call) => call.url === '/api/token/')).toBe(false)
  expect(calls.some((call) => call.url === '/api/token/13/key')).toBe(true)
})

it.each([
  { groups: [], text: 'No group found.' },
  { groupsFail: true, text: 'Failed to load groups' },
])(
  'Claude setup cannot create a key when groups are unavailable: $text',
  async (options) => {
    const { calls } = requests(options)
    renderDialog()
    const user = userEvent.setup()
    await user.click(screen.getByRole('combobox', { name: 'Agent' }))
    await user.click(await screen.findByRole('option', { name: 'Claude Code' }))
    await screen.findByText(options.text)
    expect(
      screen
        .getByRole('button', { name: 'One-click setup' })
        .hasAttribute('disabled')
    ).toBe(true)
    expect(calls.every((call) => call.method === 'get')).toBe(true)
  }
)

it.each([
  {
    groups: ['claude', 'claude-kiro'],
    expected: 'claude-opus-test',
    group: 'claude',
  },
  {
    groups: ['claude-kiro', 'claude'],
    expected: 'claude-sonnet-test',
    group: 'claude-kiro',
  },
  {
    groups: ['claude-kiro'],
    expected: 'claude-sonnet-test',
    group: 'claude-kiro',
  },
])(
  'automatically loads the first available Claude group in server order: $group',
  async ({ groups, expected, group }) => {
    requests({ groups })
    renderDialog()
    const user = userEvent.setup()
    await user.click(screen.getByRole('combobox', { name: 'Agent' }))
    await user.click(await screen.findByRole('option', { name: 'Claude Code' }))
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
        expected
      )
    )
    expect(
      within(screen.getByRole('group', { name: 'Group' })).getByRole('combobox')
    ).toHaveTextContent(group)
    expect(
      screen.getByRole('button', { name: 'One-click setup' })
    ).toBeEnabled()
  }
)

it('skips an empty first Claude group and configures a model from the next group', async () => {
  const { calls, launch } = requests({ claudeModels: { claude: [] } })
  renderDialog()
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Agent' }))
  await user.click(await screen.findByRole('option', { name: 'Claude Code' }))
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
      'claude-sonnet-test'
    )
  )
  expect(
    within(screen.getByRole('group', { name: 'Group' })).getByRole('combobox')
  ).toHaveTextContent('claude-kiro')
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  const created = calls.find((call) => call.url === '/api/token/')
  expect(JSON.parse(created?.data).group).toBe('claude-kiro')
})

it('shows loading until all Claude groups have been checked before showing no models', async () => {
  let resolveModels!: (models: string[]) => void
  const pending = new Promise<string[]>((resolve) => {
    resolveModels = resolve
  })
  const { calls } = requests({
    claudeModels: { claude: [], 'claude-kiro': pending },
  })
  renderDialog()
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Agent' }))
  await user.click(await screen.findByRole('option', { name: 'Claude Code' }))
  await waitFor(() =>
    expect(calls.some((call) => call.params?.group === 'claude-kiro')).toBe(
      true
    )
  )
  expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
    'Loading'
  )
  expect(screen.queryByText('No models available')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'One-click setup' })).toBeDisabled()
  resolveModels([])
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
      'No models available'
    )
  )
  expect(screen.getByRole('button', { name: 'One-click setup' })).toBeDisabled()
  expect(calls.every((call) => call.method === 'get')).toBe(true)
})

it('does not offer a Claude group with no available models', async () => {
  requests({ claudeModels: { 'claude-kiro': [] } })
  renderDialog()
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Agent' }))
  await user.click(await screen.findByRole('option', { name: 'Claude Code' }))
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
      'claude-opus-test'
    )
  )
  await user.click(
    within(screen.getByRole('group', { name: 'Group' })).getByRole('combobox')
  )
  expect(screen.queryByRole('option', { name: /^claude-kiro/ })).toBeNull()
  expect(
    await screen.findByRole('option', { name: /^claude / })
  ).toBeInTheDocument()
})

it('ChatGPT switches groups and creates a key for the configured custom model only after confirmation', async () => {
  const { calls, launch } = requests({
    groups: ['default', 'antigravity', 'unconfigured'],
    codexModels: {
      antigravity: ['gemini-flash', 'claude-opus'],
      unconfigured: [],
    },
    keys: [
      {
        id: 19,
        status: 1,
        group: 'default',
        expired_time: -1,
        unlimited_quota: true,
        model_limits_enabled: false,
      },
    ],
  })
  renderDialog()
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
      'gpt-6-astra'
    )
  )
  const user = userEvent.setup()
  const group = within(screen.getByRole('group', { name: 'Group' })).getByRole(
    'combobox'
  )
  await user.click(group)
  await user.click(await screen.findByRole('option', { name: /^antigravity/ }))
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
      'gemini-flash'
    )
  )
  expect(calls.every((call) => call.method === 'get')).toBe(true)
  await user.click(screen.getByRole('combobox', { name: 'Model' }))
  expect(screen.queryByRole('option', { name: 'gpt-6-astra' })).toBeNull()
  await user.click(await screen.findByRole('option', { name: 'claude-opus' }))
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  expect(
    JSON.parse(calls.find((call) => call.url === '/api/token/')?.data)
  ).toMatchObject({ group: 'antigravity' })
  expect(calls.some((call) => call.url === '/api/token/19/key')).toBe(false)
  expect(
    new URL(String(launch.mock.calls[0][0])).searchParams.get('model')
  ).toBe('claude-opus')
  await user.click(group)
  expect(screen.queryByRole('option', { name: /^unconfigured/ })).toBeNull()
  expect(
    await screen.findByRole('option', { name: /^antigravity/ })
  ).toBeInTheDocument()
  expect(group).toHaveTextContent('antigravity')
})

it.each([
  { groups: [], text: 'No group found.' },
  { groupsFail: true, text: 'Failed to load groups' },
])(
  'ChatGPT does not configure a key when permitted groups are unavailable: $text',
  async (options) => {
    const { calls, launch } = requests(options)
    renderDialog()
    await screen.findByText(options.text)
    expect(
      screen.getByRole('button', { name: 'One-click setup' })
    ).toBeDisabled()
    expect(calls.every((call) => call.method === 'get')).toBe(true)
    expect(calls.some((call) => call.url === '/api/user/models')).toBe(false)
    expect(launch).not.toHaveBeenCalled()
  }
)

it('prefers Auto when available and creates a key that inherits the global Auto groups', async () => {
  const { calls, launch } = requests({
    groups: ['default', 'auto'],
    codexModels: { auto: ['gpt-6.2-astra'] },
    keys: [{ ...selectedKey, model_limits_enabled: false }],
  })
  renderDialog()
  const group = within(screen.getByRole('group', { name: 'Group' })).getByRole(
    'combobox'
  )
  await waitFor(() => expect(group).toHaveTextContent('auto'))
  expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
    'gpt-6.2-astra'
  )
  await userEvent.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  const created = calls.find(
    (call) => call.method === 'post' && call.url === '/api/token/'
  )
  expect(JSON.parse(String(created?.data))).toMatchObject({
    name: 'CodexBei',
    group: 'auto',
    auto_groups: [],
  })
})

it('falls back to the default group when Auto has no available models', async () => {
  requests({ groups: ['auto', 'default'], codexModels: { auto: [] } })
  renderDialog()
  const group = within(screen.getByRole('group', { name: 'Group' })).getByRole(
    'combobox'
  )
  await waitFor(() => expect(group).toHaveTextContent('default'))
})

it.each([
  { agent: 'Claude Code', autoModels: ['claude-opus-4-7'], group: 'auto' },
  { agent: 'Claude Code', autoModels: [], group: 'claude-kiro' },
  { agent: 'Claude Desktop', autoModels: ['claude-opus-4-7'], group: 'auto' },
  {
    agent: 'Claude Desktop',
    autoModels: ['deepseek-flash'],
    group: 'claude-kiro',
  },
])(
  '$agent selects $group based on compatible Auto models',
  async ({ agent, autoModels, group }) => {
    requests({
      groups: ['default', 'claude-kiro', 'claude', 'auto'],
      claudeModels: {
        auto: autoModels,
        'claude-kiro': ['claude-sonnet-4-6'],
        claude: ['claude-sonnet-4-5'],
      },
    })
    renderDialog()
    const user = userEvent.setup()
    await user.click(screen.getByRole('combobox', { name: 'Agent' }))
    await user.click(await screen.findByRole('option', { name: agent }))

    const groupSelect = within(
      screen.getByRole('group', { name: 'Group' })
    ).getByRole('combobox')
    expect(await within(groupSelect).findByText(group)).toBeVisible()
  }
)

it('prefers the default group when Auto is unavailable and resets to it when reopened', async () => {
  requests({
    groups: ['antigravity', 'default'],
    codexModels: { antigravity: ['gemini-flash'] },
  })
  const view = renderDialog()
  const group = within(screen.getByRole('group', { name: 'Group' })).getByRole(
    'combobox'
  )
  await waitFor(() => expect(group).toHaveTextContent('default'))
  const user = userEvent.setup()
  await user.click(group)
  await user.click(await screen.findByRole('option', { name: /^antigravity/ }))
  expect(group).toHaveTextContent('antigravity')
  view.close()
  view.reopen()
  await waitFor(() => expect(group).toHaveTextContent('default'))
  expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
    'gpt-6-astra'
  )
})

it('selects an available group when the default group has no configured models', async () => {
  requests({
    groups: ['default', 'antigravity'],
    codexModels: { default: [], antigravity: ['gemini-flash'] },
  })
  renderDialog()
  const group = within(screen.getByRole('group', { name: 'Group' })).getByRole(
    'combobox'
  )
  await waitFor(() => expect(group).toHaveTextContent('antigravity'))
  expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
    'gemini-flash'
  )
  await userEvent.click(group)
  expect(screen.queryByRole('option', { name: /^default/ })).toBeNull()
})

it('Claude Desktop offers native Claude models and launches its dedicated preset after confirmation', async () => {
  const { calls, launch } = requests({
    claudeModels: {
      claude: ['claude-sonnet-5-5', 'deepseek-flash'],
      'claude-kiro': ['claude-fable-5-2'],
    },
  })
  renderDialog()
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Agent' }))
  await user.click(
    await screen.findByRole('option', { name: 'Claude Desktop' })
  )
  await waitFor(() =>
    expect(
      screen.getByRole('combobox', { name: 'Model' }).textContent
    ).toContain('claude-sonnet-5-5')
  )
  await user.click(screen.getByRole('combobox', { name: 'Model' }))
  expect(
    await screen.findByRole('option', { name: 'claude-sonnet-5-5' })
  ).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'deepseek-flash' })).toBeNull()
  await user.keyboard('{Escape}')
  expect(calls.every((call) => call.method === 'get')).toBe(true)
  await user.click(screen.getByRole('button', { name: 'One-click setup' }))
  await waitFor(() => expect(launch).toHaveBeenCalledOnce())
  const created = calls.find((call) => call.url === '/api/token/')
  expect(JSON.parse(String(created?.data))).toMatchObject({
    name: 'CodexBei-Claude-Desktop',
    group: 'claude',
    cross_group_retry: false,
  })
  const link = new URL(String(launch.mock.calls[0][0]))
  expect(link.pathname).toBe('/claude-desktop')
  expect(link.searchParams.get('preset')).toBe('claude-desktop-v1')
  expect(link.searchParams.get('base_url')).toBe('https://api.beiapi.cn')
  expect(link.searchParams.get('model')).toBe('claude-sonnet-5-5')
  expect(document.body.textContent).not.toContain(
    'fixture-not-a-real-credential'
  )
  expect(document.querySelector('a[href*="api_key="]')).toBeNull()
})

it('Claude Desktop without native models cannot create a key or launch', async () => {
  const { calls, launch } = requests({
    claudeModels: { claude: ['deepseek-flash'], 'claude-kiro': ['kimi-k3'] },
  })
  renderDialog()
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: 'Agent' }))
  await user.click(
    await screen.findByRole('option', { name: 'Claude Desktop' })
  )
  await screen.findByText('No group found.')
  expect(
    (
      screen.getByRole('button', {
        name: 'One-click setup',
      }) as HTMLButtonElement
    ).disabled
  ).toBe(true)
  expect(calls.every((call) => call.method === 'get')).toBe(true)
  expect(launch).not.toHaveBeenCalled()
})
