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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'

import { AnnouncementReminder } from '@/components/announcement-popup'
import type { AnnouncementItem } from '@/features/dashboard/types'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

const i18n = createInstance()
await i18n.init({ lng: 'en', resources: { en: { translation: {} } } })
const clients: QueryClient[] = []
afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  useAuthStore.getState().auth.reset()
  vi.restoreAllMocks()
  localStorage.clear()
})

const announcement: AnnouncementItem = {
  id: 1,
  content: '## Pricing update\n\nPlease read this announcement.',
  publishDate: '2020-01-01T00:00:00Z',
  popup: true,
}

function mount(
  announcements = [announcement],
  enabled = true,
  userId: number | null = 1
) {
  useAuthStore
    .getState()
    .auth.setUser(userId ? { id: userId, username: 'test', role: 1 } : null)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(client)
  client.setQueryData(['status'], {
    announcements_enabled: enabled,
    announcements,
  })
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AnnouncementReminder />
      </QueryClientProvider>
    </I18nextProvider>
  )
  return { ...view, client }
}

it('automatically displays a published popup and remembers acknowledgement after remount', async () => {
  const first = mount()
  expect(
    screen.getByRole('dialog', { name: 'Important announcement' })
  ).toBeDefined()
  expect(
    await screen.findByText('Please read this announcement.')
  ).toBeDefined()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  first.unmount()
  mount()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('shows a changed announcement again and keeps acknowledgements separate for another account', async () => {
  const view = mount()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  act(() => {
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      announcements: [{ ...announcement, content: 'Updated pricing' }],
    })
  })
  expect(await screen.findByText('Updated pricing')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  act(() =>
    useAuthStore.getState().auth.setUser({ id: 2, username: 'second', role: 1 })
  )
  expect(await screen.findByText('Updated pricing')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  act(() =>
    useAuthStore.getState().auth.setUser({ id: 1, username: 'test', role: 1 })
  )
  expect(screen.queryByRole('dialog')).toBeNull()
})

it.each([
  {
    name: 'disabled announcements',
    items: [announcement],
    enabled: false,
    userId: 1,
  },
  {
    name: 'signed-out visitor',
    items: [announcement],
    enabled: true,
    userId: null,
  },
  {
    name: 'ordinary announcement',
    items: [{ ...announcement, popup: false }],
    enabled: true,
    userId: 1,
  },
  {
    name: 'legacy announcement without a popup option',
    items: [{ ...announcement, popup: undefined }],
    enabled: true,
    userId: 1,
  },
  {
    name: 'scheduled announcement',
    items: [{ ...announcement, publishDate: '2999-01-01T00:00:00Z' }],
    enabled: true,
    userId: 1,
  },
  { name: 'empty announcements', items: [], enabled: true, userId: 1 },
])('does not open a popup for $name', ({ items, enabled, userId }) => {
  mount(items, enabled, userId)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('shows unread popups newest first and allows keyboard dismissal', async () => {
  mount([
    announcement,
    {
      ...announcement,
      id: 2,
      content: 'Newer announcement',
      publishDate: '2020-02-01T00:00:00Z',
    },
  ])
  expect(await screen.findByText('Newer announcement')).toBeDefined()
  const user = userEvent.setup()
  await user.keyboard('{Escape}')
  expect(
    await screen.findByText('Please read this announcement.')
  ).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('can be acknowledged for this visit when browser storage is unavailable', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage unavailable')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage unavailable')
  })
  const view = mount()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  act(() =>
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      announcements: [announcement],
    })
  )
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('waits for the server instead of displaying a removed popup from cached status', async () => {
  localStorage.setItem(
    'status',
    JSON.stringify({
      announcements_enabled: true,
      announcements: [announcement],
    })
  )
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: { announcements_enabled: true, announcements: [] },
    },
  })
  useAuthStore.getState().auth.setUser({ id: 1, username: 'test', role: 1 })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(client)
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AnnouncementReminder />
      </QueryClientProvider>
    </I18nextProvider>
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() =>
    expect(client.getQueryData(['status'])).toMatchObject({ announcements: [] })
  )
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('queues an invitation behind public announcements without storing it in browser storage', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          ...announcement,
          popupTitle: '🎓 Group benefits',
          content: 'Exclusive invitation',
          applicationContent:
            'Contact us\n![Custom QR](https://example.org/qr.png)',
        },
      },
    })
    .mockResolvedValue({ data: { success: true, data: null } })
  const user = userEvent.setup()
  const view = mount()
  act(() =>
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      has_targeted_popups: true,
      announcements: [announcement],
    })
  )
  expect(post).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  expect(
    await screen.findByRole('dialog', { name: '🎓 Group benefits' })
  ).toBeDefined()
  expect(await screen.findByText('Exclusive invitation')).toBeDefined()
  expect(post).toHaveBeenCalledTimes(1)
  expect(post).toHaveBeenCalledWith('/api/user/self/announcement-popup')
  expect(screen.queryByRole('img')).toBeNull()
  await user.click(
    screen.getByRole('button', { name: 'Apply for my research group' })
  )
  expect(
    (await screen.findByRole('img', { name: 'Custom QR' })).getAttribute('src')
  ).toBe('https://example.org/qr.png')
  expect(screen.getByText('Contact us')).toBeDefined()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(localStorage.getItem('announcement-popup-read:1')).not.toContain(
    'Exclusive invitation'
  )
  await waitFor(() => expect(post).toHaveBeenCalledTimes(3))
  expect(post.mock.calls.map(([url]) => url)).toEqual([
    '/api/user/self/announcement-popup',
    '/api/user/self/announcement-popup/1/click',
    '/api/user/self/announcement-popup',
  ])
})

it('dismisses a targeted invitation and uses the server response for a different account', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          ...announcement,
          content: 'First user only',
          applicationContent:
            'Contact us\n![Custom QR](https://example.org/qr.png)',
        },
      },
    })
    .mockResolvedValue({ data: { success: true, data: null } })
  const view = mount([])
  act(() =>
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      has_targeted_popups: true,
      announcements: [],
    })
  )
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Not now' }))
  await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
  act(() =>
    useAuthStore.getState().auth.setUser({ id: 2, username: 'second', role: 1 })
  )
  await waitFor(() => expect(post).toHaveBeenCalledTimes(3))
  expect(post).not.toHaveBeenCalledWith(
    '/api/user/self/announcement-popup/1/click'
  )
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('ignores a late response for an account that has signed out', async () => {
  type Response = { data: { success: boolean; data: AnnouncementItem } }
  let deliver!: (response: Response) => void
  const delayed = new Promise<Response>((resolve) => {
    deliver = resolve
  })
  const post = vi
    .spyOn(api, 'post')
    .mockReturnValueOnce(delayed)
    .mockResolvedValue({ data: { success: true, data: null } })
  const view = mount([])
  act(() =>
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      has_targeted_popups: true,
      announcements: [],
    })
  )
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
  act(() =>
    useAuthStore.getState().auth.setUser({ id: 2, username: 'second', role: 1 })
  )
  await act(async () =>
    deliver({
      data: {
        success: true,
        data: { ...announcement, content: 'First user only' },
      },
    })
  )
  await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('treats a standalone image URL as the QR code only after applying', async () => {
  const url = 'https://example.org/group-qr.png?size=320&lang=zh'
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValueOnce({
      data: {
        success: true,
        data: { ...announcement, applicationContent: url },
      },
    })
    .mockRejectedValueOnce(new Error('Click reporting unavailable'))
    .mockResolvedValue({ data: { success: true, data: null } })
  const view = mount([])
  act(() =>
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      has_targeted_popups: true,
    })
  )
  const user = userEvent.setup()
  const apply = await screen.findByRole('button', {
    name: 'Apply for my research group',
  })
  expect(screen.queryByRole('img')).toBeNull()
  await user.click(apply)
  const image = await screen.findByRole('img', { name: 'QR code' })
  expect(image.getAttribute('src')).toBe(url)
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  await waitFor(() => expect(post).toHaveBeenCalledTimes(3))
  expect(post.mock.calls.filter(([url]) => url.endsWith('/click'))).toEqual([
    ['/api/user/self/announcement-popup/1/click'],
  ])
})

it('keeps a targeted notice without application content as a single step', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValueOnce({ data: { success: true, data: announcement } })
    .mockResolvedValue({ data: { success: true, data: null } })
  const view = mount([])
  act(() =>
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      has_targeted_popups: true,
    })
  )
  const user = userEvent.setup()
  const close = await screen.findByRole('button', { name: 'I understand' })
  expect(
    screen.queryByRole('button', { name: 'Apply for my research group' })
  ).toBeNull()
  await user.click(close)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(post).toHaveBeenCalledWith('/api/user/self/announcement-popup/1/click')
})

it('tracks only the delivered announcement when opening a link', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          ...announcement,
          id: 1800000000000,
          popupAction: 'link',
          linkUrl: '/docs',
        },
      },
    })
    .mockResolvedValue({ data: { success: true, data: null } })
  const view = mount([])
  act(() =>
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      has_targeted_popups: true,
    })
  )
  const link = await screen.findByRole('link', { name: 'Open link' })
  link.addEventListener('click', (event) => event.preventDefault())
  await userEvent.click(link)
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      '/api/user/self/announcement-popup/1800000000000/click'
    )
  )
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('shows a custom public title and keeps the default for whitespace', async () => {
  const view = mount([{ ...announcement, popupTitle: '   ' }])
  expect(
    screen.getByRole('dialog', { name: 'Important announcement' })
  ).toBeDefined()
  act(() =>
    view.client.setQueryData(['status'], {
      announcements_enabled: true,
      announcements: [{ ...announcement, popupTitle: '  New plans  ' }],
    })
  )
  expect(await screen.findByRole('dialog', { name: 'New plans' })).toBeDefined()
})

it('shows generic details only after the primary action and dismisses on confirmation', async () => {
  const user = userEvent.setup()
  mount([
    {
      ...announcement,
      popupAction: 'details',
      detailsContent: '**More information**',
    },
  ])
  expect(screen.queryByText('More information')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'View details' }))
  expect(await screen.findByRole('dialog', { name: 'Details' })).toBeDefined()
  expect(screen.getByText('More information').tagName).toBe('STRONG')
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('opens links in an isolated new tab and lets the user dismiss without navigating', async () => {
  const user = userEvent.setup()
  mount([
    {
      ...announcement,
      popupAction: 'link',
      linkUrl: 'https://example.org/news',
      primaryLabel: 'News',
      cancelLabel: 'Skip',
    },
  ])
  const link = screen.getByRole('link', { name: 'News' })
  expect(link.getAttribute('href')).toBe('https://example.org/news')
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toContain('noopener')
  await user.click(screen.getByRole('button', { name: 'Skip' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('never renders an invalid link as a navigation action', () => {
  mount([
    { ...announcement, popupAction: 'link', linkUrl: 'javascript:alert(1)' },
  ])
  expect(screen.queryByRole('link')).toBeNull()
})
