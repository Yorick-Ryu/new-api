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
import type { QuickFilterKey, SortKey } from './types'

export const MS_PER_DAY = 86_400_000

export const MAX_COMPARE_REPOS = 4

export const FAVORITES_STORAGE_KEY = 'beiapi-skills.favorites'
export const FAVORITES_ONLY_STORAGE_KEY = 'beiapi-skills.favoritesOnly'

export const ALL_PLATFORMS_VALUE = '__all__'

export const PLATFORM_LABELS: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  mcp: 'MCP',
  gemini: 'Gemini',
  cursor: 'Cursor',
  opencode: 'OpenCode',
  cline: 'Cline',
}

export const CHART_SERIES_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
] as const

export const SORT_OPTIONS: ReadonlyArray<{
  value: SortKey
  labelKey: string
}> = [
  { value: 'rank', labelKey: 'academicSkills.sort.rank' },
  { value: 'trend_score', labelKey: 'academicSkills.sort.trendScore' },
  { value: 'star_delta_7d', labelKey: 'academicSkills.sort.starDelta7d' },
  { value: 'star_delta_30d', labelKey: 'academicSkills.sort.starDelta30d' },
  { value: 'skills_count', labelKey: 'academicSkills.sort.skillsCount' },
  { value: 'stars', labelKey: 'academicSkills.sort.stars' },
  { value: 'last_push_date', labelKey: 'academicSkills.sort.lastPushDate' },
]

export const QUICK_FILTER_OPTIONS: ReadonlyArray<{
  key: QuickFilterKey
  labelKey: string
}> = [
  { key: 'featured', labelKey: 'academicSkills.quickFilters.featured' },
  { key: 'hot', labelKey: 'academicSkills.quickFilters.hot' },
  { key: 'active', labelKey: 'academicSkills.quickFilters.active' },
  { key: 'citations', labelKey: 'academicSkills.quickFilters.citations' },
]

export const UPSTREAM_REPO_URL =
  'https://github.com/kael-odin/awesome-academic-research-skills'
export const UPSTREAM_SITE_URL =
  'https://kael-odin.github.io/awesome-academic-research-skills/'
export const SETUP_GUIDE_URL = 'https://docs.beiapi.top'
