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
import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { Route } from '@/routes/skills'

it('allows direct visits on the main site only, including when other brands are allowed business origins', async () => {
  const guard = Route.options.beforeLoad
  if (!guard) throw new Error('Missing skills route guard')
  const queryClient = new QueryClient()
  const context = { context: { queryClient } } as Parameters<typeof guard>[0]
  try {
    queryClient.setQueryData(['status'], {
      site_address_configured: true,
      site_address: 'https://main.example.com',
      site_allowed_origins: [window.location.origin],
    })
    await expect(guard(context)).rejects.toMatchObject({ isNotFound: true })
    queryClient.setQueryData(['status'], {})
    await expect(guard(context)).rejects.toMatchObject({ isNotFound: true })
    queryClient.setQueryData(['status'], {
      site_address_configured: true,
      site_address: window.location.origin,
    })
    await expect(guard(context)).resolves.toBeUndefined()
  } finally {
    queryClient.clear()
  }
})
