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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  type RenderResult,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AxiosResponse } from 'axios'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import zh from '@/i18n/locales/zh.json'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { campusStatusQueryOptions } from '../api'
import {
  TopConsumerOfferDialog,
  TopConsumerOfferModal,
} from '../top-consumer-offer'

const i18n = createInstance()
await i18n.init({
  lng: 'zhCN',
  resources: { zhCN: zh },
  nsSeparator: false,
  interpolation: { escapeValue: false },
})
const offerUrl = '/api/campus/self/top-consumer-offer'
const storageKey = 'top-consumer-offer-dismissed:v1:42'
let client: QueryClient

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  useAuthStore.getState().auth.setUser({ id: 42, username: 'student', role: 1 })
  vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: null },
  } as AxiosResponse)
})

afterEach(() => {
  cleanup()
  client.clear()
  useAuthStore.getState().auth.setUser(null)
  localStorage.removeItem(storageKey)
  vi.restoreAllMocks()
})

function renderOffer(siteAllowed = true): RenderResult {
  client.setQueryData(campusStatusQueryOptions.queryKey, {
    site_allowed: siteAllowed,
    enabled: false,
  })
  return render(
    <QueryClientProvider client={client}>
      <TopConsumerOfferDialog />
    </QueryClientProvider>
  )
}

function offerResponse(eligible: boolean): AxiosResponse {
  return {
    data: { success: true, data: { eligible, rank: 3 } },
  } as AxiosResponse
}

it('skips the offer request when signed out or on a disallowed site', () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue(offerResponse(true))
  const view = renderOffer(false)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  view.unmount()
  useAuthStore.getState().auth.setUser(null)
  renderOffer()
  expect(get).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it.each([
  ['ineligible', offerResponse(false)],
  [
    'unavailable',
    { data: { success: false, message: 'Unavailable' } } as AxiosResponse,
  ],
])('keeps the offer hidden when eligibility is %s', async (_, response) => {
  const get = vi.spyOn(api, 'get').mockResolvedValue(response)
  renderOffer()
  await waitFor(() => {
    expect(get).toHaveBeenCalledWith(offerUrl)
    expect(client.isFetching()).toBe(0)
  })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(localStorage.getItem(storageKey)).toBeNull()
})

it('waits for an existing alert to close before showing the benefits', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue(offerResponse(true))
  const alert = render(<div role='alertdialog' aria-label='Existing alert' />)
  renderOffer()
  await waitFor(() => {
    expect(get).toHaveBeenCalledWith(offerUrl)
    expect(client.isFetching()).toBe(0)
  })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  alert.unmount()
  expect(await screen.findByRole('dialog', { name: /top 10/i })).toBeVisible()
})

it('shows the benefits, switches WeChat accounts and returns to the overview', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'get').mockResolvedValue(offerResponse(true))
  renderOffer()
  expect(await screen.findByRole('dialog', { name: /top 10/i })).toBeVisible()
  expect(
    screen.getByRole('heading', { name: /Earn on every top-up/ })
  ).toBeVisible()
  expect(
    screen.getByRole('heading', { name: /\$18 in token credits/ })
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: /Apply now/ }))
  expect(api.post).toHaveBeenCalledWith(
    '/api/campus/self/top-consumer-offer/event',
    { action: 'view', campaign_id: 'v1' }
  )
  expect(api.post).toHaveBeenCalledWith(
    '/api/campus/self/top-consumer-offer/event',
    { action: 'click', campaign_id: 'v1' }
  )
  expect(screen.getByRole('dialog', { name: 'Apply on WeChat' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Back to benefits' })).toHaveFocus()
  expect(
    screen.getByRole('tab', { name: 'Main WeChat', selected: true })
  ).toBeVisible()
  const primary = screen.getByRole('img', {
    name: /WeChat QR code for Bei Loves Life/,
  })
  expect(primary).toHaveAttribute('src', '/beiapi-assets/wechat-primary-qr.png')
  expect(primary).toHaveClass('bg-white', 'p-2')
  await user.click(screen.getByRole('tab', { name: 'Backup WeChat' }))
  expect(
    screen.getByRole('tab', { name: 'Backup WeChat', selected: true })
  ).toBeVisible()
  expect(
    screen.getByRole('img', { name: 'WeChat QR code for Bei in Grad School' })
  ).toHaveAttribute('src', '/beiapi-assets/wechat-backup-qr.png')
  await user.keyboard('{ArrowLeft}{Enter}')
  expect(
    screen.getByRole('tab', { name: 'Main WeChat', selected: true })
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Back to benefits' }))
  expect(screen.getByRole('button', { name: /Apply now/ })).toBeVisible()
  expect(localStorage.getItem(storageKey)).toBeNull()
})

it('stacks benefits and the QR panel on narrow screens and keeps guarantees in pairs', async () => {
  const user = userEvent.setup()
  render(
    <TopConsumerOfferModal open onOpenChange={vi.fn()} onDismiss={vi.fn()} />
  )
  const benefits = screen.getByRole('heading', { name: /Earn on every top-up/ })
  const support = screen.getByRole('heading', { name: 'Full setup support' })
  expect(benefits.closest('.grid-cols-1')).toHaveClass('sm:grid-cols-2')
  expect(support.closest('.grid-cols-2')).toHaveClass('sm:grid-cols-4')
  await user.click(screen.getByRole('button', { name: /Apply now/ }))
  expect(screen.getByRole('tablist').closest('.grid-cols-1')).toHaveClass(
    'md:grid-cols-[260px_1fr]'
  )
})

it('previews the Chinese verification note and copies the selected size and custom group name', async () => {
  const user = userEvent.setup()
  const copy = vi.spyOn(navigator.clipboard, 'writeText')
  render(
    <I18nextProvider i18n={i18n}>
      <TopConsumerOfferModal
        open
        rank={3}
        onOpenChange={vi.fn()}
        onDismiss={vi.fn()}
      />
    </I18nextProvider>
  )
  await user.click(screen.getByRole('button', { name: /立即申请/ }))
  const input = screen.getByRole('textbox', { name: /好友验证备注/ })
  expect(input).toHaveValue('课题组')
  expect(
    screen.getByRole('button', { name: '5人', pressed: true })
  ).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('课题组+预计5人')
  await user.clear(input)
  await user.click(screen.getByRole('button', { name: '8人' }))
  expect(
    screen.getByRole('button', { name: '8人', pressed: true })
  ).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('课题组+预计8人')
  await user.type(input, 'AI & NLP')
  expect(screen.getByRole('status')).toHaveTextContent('AI & NLP+预计8人')
  await user.click(screen.getByRole('button', { name: '复制备注' }))
  expect(copy).toHaveBeenCalledWith('AI & NLP+预计8人')
})

it('still closes the offer for this visit when storage is unavailable', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'get').mockResolvedValue(offerResponse(true))
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage blocked', 'SecurityError')
  })
  renderOffer()
  await user.click(await screen.findByRole('button', { name: 'Not now' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(localStorage.getItem(storageKey)).toBeNull()
})

it.each(['Not now', 'Close', 'Escape'])(
  'persists dismissal via %s only for the current user',
  async (action) => {
    const user = userEvent.setup()
    const get = vi.spyOn(api, 'get').mockResolvedValue(offerResponse(true))
    const view = renderOffer()
    await screen.findByRole('dialog')
    if (action === 'Escape') {
      await user.click(screen.getByRole('button', { name: /Apply now/ }))
  expect(api.post).toHaveBeenCalledWith(
    '/api/campus/self/top-consumer-offer/event',
    { action: 'view', campaign_id: 'v1' }
  )
  expect(api.post).toHaveBeenCalledWith(
    '/api/campus/self/top-consumer-offer/event',
    { action: 'click', campaign_id: 'v1' }
  )
      await user.keyboard('{Escape}')
    } else {
      await user.click(screen.getByRole('button', { name: action }))
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem(storageKey)).toBe('1')
    view.unmount()
    get.mockClear()
    renderOffer()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    act(() =>
      useAuthStore
        .getState()
        .auth.setUser({ id: 43, username: 'labmate', role: 1 })
    )
    expect(await screen.findByRole('dialog', { name: /top 10/i })).toBeVisible()
    expect(get).toHaveBeenCalledWith(offerUrl)
  }
)
