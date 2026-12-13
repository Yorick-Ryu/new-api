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
import { queryOptions } from '@tanstack/react-query'

import { buildDataset } from './lib/utils'
import type {
  AcademicSkillsDataset,
  FeaturedResponse,
  HistoryResponse,
  RankingsResponse,
} from './types'

async function fetchStaticJson<T>(path: string): Promise<T> {
  const response = await fetch(path, {
    cache: 'no-cache',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(`Failed to fetch ${path} (${response.status})`)
  }
  return (await response.json()) as T
}

export async function fetchAcademicSkillsDataset(): Promise<AcademicSkillsDataset> {
  const [rankings, history, featured] = await Promise.all([
    fetchStaticJson<RankingsResponse>('/skills-data/rankings.json'),
    fetchStaticJson<HistoryResponse>('/skills-data/history.json').catch(
      () => null
    ),
    fetchStaticJson<FeaturedResponse>('/skills-data/featured.json').catch(
      () => null
    ),
  ])

  if (!Array.isArray(rankings?.items)) {
    throw new Error('Invalid rankings dataset')
  }

  return buildDataset(rankings, history, featured)
}

export const academicSkillsQueryOptions = () =>
  queryOptions({
    queryKey: ['academic-skills', 'dataset'] as const,
    queryFn: fetchAcademicSkillsDataset,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    meta: { errorToast: false },
  })
