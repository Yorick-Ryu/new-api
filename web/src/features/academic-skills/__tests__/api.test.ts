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
import { afterEach, expect, it, vi } from 'vitest'

import { fetchAcademicSkillsDataset } from '../api'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('revalidates cached snapshots and displays the upstream generation time', async () => {
  const generated = '2026-12-12T16:58:30Z'
  const request = vi.fn(async (path: string, _options?: RequestInit) => {
    if (path === '/skills-data/rankings.json') {
      return Response.json({
        metadata: {
          generated_at: generated,
          synced_at: '2026-12-13T01:00:00Z',
        },
        items: [{ repo: 'org/paper-kit', stars: 10 }],
      })
    }
    return new Response(null, { status: 503 })
  })
  vi.stubGlobal('fetch', request)
  const dataset = await fetchAcademicSkillsDataset()
  for (const file of ['rankings', 'history']) {
    expect(request).toHaveBeenCalledWith(
      `/skills-data/${file}.json`,
      expect.objectContaining({ cache: 'no-cache' })
    )
  }
  expect(dataset.snapshotTime).toBe(Date.parse(generated))
  expect(dataset.repos[0].repo).toBe('org/paper-kit')
  expect(dataset.seriesByRepo.size).toBe(0)
})
