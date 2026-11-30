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
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { Wallet } from '..'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

afterEach(() => {
  cleanup()
  queryClient.clear()
})

function openWallet(online: boolean, stripe = false) {
  queryClient.setQueryData(['status'], {})
  const responses: Record<string, unknown> = {
    '/api/user/topup/info': {
      enable_online_topup: online,
      enable_stripe_topup: stripe,
      enable_redemption: true,
      min_topup: 2,
      stripe_min_topup: 5,
      pay_methods: [],
      amount_options: [10],
      discount: {},
    },
    '/api/user/self': { quota: 0, aff_quota: 0 },
    '/api/user/aff': '',
    '/api/campus/self': { member: { coupon_state: '' } },
  }
  vi.spyOn(api, 'get').mockImplementation(async (path) => ({
    data: { success: true, data: responses[path] },
  }))
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true, data: '10.00' } })
  render(
    <QueryClientProvider client={queryClient}>
      <Wallet />
    </QueryClientProvider>
  )
  return post
}

it('skips the initial quote on a wallet limited to redemption codes', async () => {
  const post = openWallet(false)
  expect(
    await screen.findByText(
      'Online topup is not enabled. Please use redemption code or contact administrator.'
    )
  ).toBeVisible()
  expect(post).not.toHaveBeenCalled()
})

it.each([
  { online: true, stripe: false, path: '/api/user/amount', amount: 2 },
  {
    online: false,
    stripe: true,
    path: '/api/user/stripe/amount',
    amount: 5,
  },
])(
  'automatically quotes the configured minimum through $path',
  async (mode) => {
    const post = openWallet(mode.online, mode.stripe)
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        mode.path,
        expect.objectContaining({ amount: mode.amount }),
        expect.any(Object)
      )
    )
  }
)
