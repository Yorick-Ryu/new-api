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
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { AnnouncementsSection } from '../announcements-section'

const clients: QueryClient[] = []
afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
})

async function openAnnouncementForm() {
  const i18n = createInstance()
  await i18n.init({ lng: 'en', resources: { en: { translation: {} } } })
  const client = new QueryClient()
  clients.push(client)
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AnnouncementsSection enabled data='[]' />
      </QueryClientProvider>
    </I18nextProvider>
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Add Announcement' }))
  return user
}

it.each(['公', '😀'])(
  'accepts an announcement containing 500 %s characters',
  async (character) => {
    const user = await openAnnouncementForm()
    await user.click(screen.getByRole('textbox', { name: 'Content' }))
    await user.paste(character.repeat(500))
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByText(character.repeat(500))).toBeDefined()
  }
)

it('counts Chinese, emoji, Markdown symbols and newlines in the editor', async () => {
  const user = await openAnnouncementForm()
  await user.click(screen.getByRole('textbox', { name: 'Content' }))
  await user.paste('## 公告\n😀')
  expect(screen.getByText('7 / 500')).toBeDefined()
})

it('rejects 501 characters and allows correction to 500 without truncating input', async () => {
  const user = await openAnnouncementForm()
  const content = screen.getByRole('textbox', { name: 'Content' })
  await user.click(content)
  await user.paste('公'.repeat(501))
  await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(
    await screen.findByText('Content must be at most 500 characters')
  ).toBeDefined()
  expect(content.getAttribute('aria-invalid')).toBe('true')
  expect((content as HTMLTextAreaElement).value).toBe('公'.repeat(501))
  await user.clear(content)
  await user.paste('公'.repeat(500))
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('accepts 200 Unicode notes characters and rejects 201', async () => {
  const user = await openAnnouncementForm()
  await user.type(screen.getByRole('textbox', { name: 'Content' }), '公告')
  const extra = screen.getByRole('textbox', { name: 'Extra Notes (Optional)' })
  await user.click(extra)
  await user.paste('😀'.repeat(201))
  await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(
    await screen.findByText('Extra must be at most 200 characters')
  ).toBeDefined()
  expect(extra.getAttribute('aria-invalid')).toBe('true')
  await user.clear(extra)
  await user.paste('😀'.repeat(200))
  expect(screen.getByText('200 / 200')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('previews a popup and saves the popup option with the announcement', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = await openAnnouncementForm()
  await user.type(
    screen.getByRole('textbox', { name: 'Content' }),
    'Important update'
  )
  const popup = screen.getByRole('checkbox', { name: 'Show as popup' })
  expect(popup.getAttribute('aria-checked')).toBe('false')
  await user.click(popup)
  await user.click(screen.getByRole('button', { name: 'Preview popup' }))
  const preview = await screen.findByRole('dialog', {
    name: 'Important announcement',
  })
  expect(await within(preview).findByText('Important update')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() => expect(put).toHaveBeenCalled())
  const payload = put.mock.calls[0][1] as { key: string; value: string }
  expect(payload.key).toBe('console_setting.announcements')
  expect(JSON.parse(payload.value)).toEqual([
    expect.objectContaining({ content: 'Important update', popup: true }),
  ])
})

it('requires valid recipients, previews a custom second popup and saves only distinct account IDs', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true } })
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = await openAnnouncementForm()
  await user.type(
    screen.getByRole('textbox', { name: 'Content' }),
    'Private invitation'
  )
  expect(
    screen
      .getByRole('radio', { name: 'All users' })
      .getAttribute('aria-checked')
  ).toBe('true')
  await user.click(screen.getByRole('radio', { name: 'Specific users' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Popup title (optional)' }),
    '  Group benefits  '
  )
  const add = screen.getByRole('button', { name: 'Add' })
  await user.click(add)
  const ids = screen.getByRole('textbox', { name: 'User IDs' })
  expect(
    await screen.findByText('Enter one or more valid user IDs.')
  ).toBeDefined()
  await user.type(ids, '12, 0, abc')
  await user.click(add)
  expect(ids.getAttribute('aria-invalid')).toBe('true')
  await user.clear(ids)
  await user.paste('12， 34\n12  56')
  expect(screen.getByText(/Selected users \(3\)/)).toBeDefined()
  await user.click(screen.getByRole('radio', { name: 'Open second popup' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Primary button text' }),
    'Join'
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Cancel button text' }),
    'Later'
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Second popup title' }),
    'Registration'
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Confirm button text' }),
    'Done'
  )
  await user.click(
    screen.getByRole('textbox', { name: 'Second popup content' })
  )
  await user.paste('Contact us\n![Custom QR](https://example.org/qr.png)')
  await user.click(screen.getByRole('button', { name: 'Preview popup' }))
  expect(
    await screen.findByRole('dialog', { name: 'Group benefits' })
  ).toBeDefined()
  expect(screen.getByRole('button', { name: 'Later' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Join' }))
  expect(
    await screen.findByRole('dialog', { name: 'Registration' })
  ).toBeDefined()
  expect(
    (await screen.findByRole('img', { name: 'Custom QR' })).getAttribute('src')
  ).toBe('https://example.org/qr.png')
  expect(screen.getByText('Contact us')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Done' }))
  expect(post).not.toHaveBeenCalled()
  expect(put).not.toHaveBeenCalled()
  await user.click(add)
  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  const payload = put.mock.calls[0][1] as { value: string }
  const items = JSON.parse(payload.value)
  expect(items).toEqual([
    expect.objectContaining({
      audience: 'selected',
      popupTitle: 'Group benefits',
      popup: true,
      popupAction: 'details',
      primaryLabel: 'Join',
      cancelLabel: 'Later',
      detailsTitle: 'Registration',
      confirmLabel: 'Done',
      detailsContent: 'Contact us\n![Custom QR](https://example.org/qr.png)',
      targetUserIds: [12, 34, 56],
    }),
  ])
  expect(items[0]).not.toHaveProperty('recipients')
})

it('drops the private list and application action when switching a draft back to all users', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = await openAnnouncementForm()
  await user.type(
    screen.getByRole('textbox', { name: 'Content' }),
    'Public news'
  )
  await user.click(screen.getByRole('radio', { name: 'Specific users' }))
  await user.type(screen.getByRole('textbox', { name: 'User IDs' }), '42')
  await user.click(screen.getByRole('radio', { name: 'Open second popup' }))
  await user.click(
    screen.getByRole('textbox', { name: 'Second popup content' })
  )
  await user.paste('Contact us\n![Custom QR](https://example.org/qr.png)')
  await user.click(screen.getByRole('radio', { name: 'All users' }))
  expect(screen.queryByRole('textbox', { name: 'User IDs' })).toBeNull()
  expect(screen.queryByRole('radio', { name: 'Open second popup' })).toBeNull()
  await user.click(screen.getByRole('checkbox', { name: 'Show as popup' }))
  await user.click(screen.getByRole('radio', { name: 'Open second popup' }))
  expect(
    (
      screen.getByRole('textbox', {
        name: 'Second popup content',
      }) as HTMLTextAreaElement
    ).value
  ).toBe('')
  await user.click(screen.getByRole('checkbox', { name: 'Show as popup' }))
  expect(
    screen.queryByRole('textbox', { name: 'Second popup content' })
  ).toBeNull()
  expect(screen.queryByRole('radio', { name: 'Open second popup' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  const payload = put.mock.calls[0][1] as { value: string }
  const [item] = JSON.parse(payload.value)
  expect(item).not.toHaveProperty('targetUserIds')
  expect(item).not.toHaveProperty('applicationContent')
  expect(item).not.toHaveProperty('detailsContent')
  expect(item.popup).toBe(false)
})

it('allows 80 Unicode characters, restores a saved title on edit and clears it back to the default', async () => {
  const user = await openAnnouncementForm()
  const title = screen.getByRole('textbox', { name: 'Popup title (optional)' })
  const custom = '🎓'.repeat(80)
  await user.type(screen.getByRole('textbox', { name: 'Content' }), 'News')
  await user.click(title)
  await user.paste(`${custom}x`)
  await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(
    await screen.findByText('Popup titles must be at most 80 characters.')
  ).toBeDefined()
  await user.clear(title)
  await user.paste(custom)
  await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(await screen.findByText(custom)).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  const edit = await screen.findByRole('textbox', {
    name: 'Popup title (optional)',
  })
  expect((edit as HTMLInputElement).value).toBe(custom)
  await user.clear(edit)
  await user.click(screen.getByRole('button', { name: 'Preview popup' }))
  expect(
    await screen.findByRole('dialog', { name: 'Important announcement' })
  ).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'I understand' }))
  await user.click(screen.getByRole('button', { name: 'Update' }))
  await waitFor(() => expect(screen.queryByText(custom)).toBeNull())
})

it('validates the active action and only saves its fields for a public popup', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = await openAnnouncementForm()
  await user.type(screen.getByRole('textbox', { name: 'Content' }), 'Release')
  await user.click(screen.getByRole('checkbox', { name: 'Show as popup' }))
  await user.click(screen.getByRole('radio', { name: 'Open second popup' }))
  await user.click(screen.getByRole('button', { name: 'Preview popup' }))
  expect(
    await screen.findByText('Enter 1 to 500 characters for the second popup.')
  ).toBeDefined()
  await user.type(
    screen.getByRole('textbox', { name: 'Second popup content' }),
    'Old draft'
  )
  await user.click(screen.getByRole('radio', { name: 'Open link' }))
  const url = screen.getByRole('textbox', { name: /Link URL/ })
  await user.type(url, 'javascript:alert(1)')
  await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(
    await screen.findByText(
      'Enter an HTTP(S) URL or a site path starting with /.'
    )
  ).toBeDefined()
  await user.clear(url)
  await user.type(url, '/docs')
  await user.click(screen.getByRole('button', { name: 'Preview popup' }))
  expect(
    (await screen.findByRole('link', { name: 'Open link' })).getAttribute(
      'href'
    )
  ).toBe('/docs')
  await user.click(screen.getByRole('button', { name: 'Not now' }))
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  const [item] = JSON.parse((put.mock.calls[0][1] as { value: string }).value)
  expect(item).toMatchObject({
    popup: true,
    popupAction: 'link',
    linkUrl: '/docs',
  })
  expect(item).not.toHaveProperty('detailsContent')
})

it('previews, saves and reopens a two-step announcement for all users without IDs', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = await openAnnouncementForm()
  expect(
    screen
      .getByRole('radio', { name: 'All users' })
      .getAttribute('aria-checked')
  ).toBe('true')
  const popup = screen.getByRole('checkbox', { name: 'Show as popup' })
  expect(popup.getAttribute('aria-checked')).toBe('false')
  expect(screen.queryByRole('radio', { name: 'Open second popup' })).toBeNull()
  await user.click(popup)
  expect(
    screen
      .getByRole('radio', { name: 'Close popup' })
      .getAttribute('aria-checked')
  ).toBe('true')
  expect(
    screen.queryByRole('textbox', { name: 'Second popup content' })
  ).toBeNull()
  const second = screen.getByRole('radio', { name: 'Open second popup' })
  expect(second.getAttribute('aria-checked')).toBe('false')
  await user.click(second)
  expect(popup.getAttribute('aria-checked')).toBe('true')
  expect(second.getAttribute('aria-checked')).toBe('true')
  await user.type(screen.getByRole('textbox', { name: 'Content' }), 'New plans')
  expect(screen.queryByRole('textbox', { name: 'User IDs' })).toBeNull()
  await user.type(
    screen.getByRole('textbox', { name: 'Second popup title' }),
    'Plan details'
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Second popup content' }),
    '**Compare plans**'
  )
  await user.click(screen.getByRole('button', { name: 'Preview popup' }))
  await user.click(await screen.findByRole('button', { name: 'View details' }))
  const preview = await screen.findByRole('dialog', { name: 'Plan details' })
  expect(within(preview).getByText('Compare plans')).toBeDefined()
  await user.click(
    within(preview).getByRole('button', { name: 'I understand' })
  )
  expect(put).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  const [item] = JSON.parse((put.mock.calls[0][1] as { value: string }).value)
  expect(item).toMatchObject({
    popup: true,
    popupAction: 'details',
    detailsTitle: 'Plan details',
    detailsContent: '**Compare plans**',
  })
  expect(item).not.toHaveProperty('targetUserIds')
  expect(item).not.toHaveProperty('audience', 'selected')
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  expect(
    (
      await screen.findByRole('radio', { name: 'Open second popup' })
    ).getAttribute('aria-checked')
  ).toBe('true')
  expect(screen.getByDisplayValue('**Compare plans**')).toBeDefined()
})
