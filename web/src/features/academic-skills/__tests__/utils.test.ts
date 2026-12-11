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
import { describe, expect, it } from 'vitest'

import {
  buildDataset,
  filterAndSortRepos,
  formatSignedNumber,
  parseCategoryFromHash,
  safeExternalUrl,
} from '../lib/utils'
import type { FeaturedResponse, RankingsResponse } from '../types'

const SAMPLE_RANKINGS: RankingsResponse = {
  metadata: {
    generated_at: '2026-12-10T00:00:00Z',
  },
  items: [
    {
      rank: 1,
      repo: 'org/paper-kit',
      stars: 1200,
      star_delta_7d: 120,
      star_delta_30d: 400,
      trend_score: 95,
      trend: { id: 'hot', zh: '热门上升', en: 'Hot' },
      category: { id: 'paper-writing', zh: '论文写作', en: 'Paper Writing' },
      description: 'Write and revise papers',
      agents: ['claude-code'],
      last_push_date: '2026-12-09',
      verifies_citations: true,
      skills_count: 10,
    },
    {
      rank: 2,
      repo: 'org/peer-review-agent',
      stars: 800,
      star_delta_7d: 40,
      star_delta_30d: 90,
      trend_score: 50,
      trend: { id: 'steady', zh: '稳定', en: 'Steady' },
      category: { id: 'peer-review', zh: '同行评审', en: 'Peer Review' },
      description: 'Simulate peer review',
      agents: ['codex'],
      last_push_date: '2026-11-01',
      verifies_citations: false,
      skills_count: 4,
    },
  ],
}

const SAMPLE_FEATURED: FeaturedResponse = {
  items: [
    {
      repo: 'org/paper-kit',
      featured: true,
      badge: '论文全流程',
    },
  ],
}

describe('academic-skills utils', () => {
  it('filters by category, platform, quick filters, and favorites', () => {
    const dataset = buildDataset(SAMPLE_RANKINGS, null, SAMPLE_FEATURED)

    const byCategory = filterAndSortRepos(dataset, {
      category: 'peer-review',
      platform: '',
      search: '',
      quickFilters: new Set(),
      favoritesOnly: false,
      favorites: new Set(),
      sort: 'rank',
    })
    expect(byCategory.map((item) => item.repo)).toEqual([
      'org/peer-review-agent',
    ])

    const byQuickFilters = filterAndSortRepos(dataset, {
      category: '',
      platform: 'claude-code',
      search: 'papers',
      quickFilters: new Set(['featured', 'hot', 'active', 'citations']),
      favoritesOnly: true,
      favorites: new Set(['org/paper-kit']),
      sort: 'star_delta_7d',
    })
    expect(byQuickFilters.map((item) => item.repo)).toEqual(['org/paper-kit'])
  })

  it('parses category from hash safely', () => {
    expect(parseCategoryFromHash('#cat=peer-review')).toBe('peer-review')
    expect(parseCategoryFromHash('')).toBe('')
  })

  it('validates external URLs and rejects javascript schemes', () => {
    expect(safeExternalUrl('https://github.com/org/repo')).toBe(
      'https://github.com/org/repo'
    )
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull()
    expect(safeExternalUrl('')).toBeNull()
  })

  it('formats signed numbers with locale', () => {
    expect(formatSignedNumber(42, 'en-US')).toBe('+42')
    expect(formatSignedNumber(0, 'en-US')).toBe('0')
    expect(formatSignedNumber(undefined, 'en-US')).toBe('—')
  })
})
