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

export interface LocalizedLabel {
  id: string
  zh?: string
  en?: string
}

export interface RepoLicense {
  key?: string
  name?: string
  spdx_id?: string
}

export interface SkillRepo {
  rank: number
  repo: string
  stars: number
  star_delta_1d?: number
  star_delta_7d?: number
  star_delta_30d?: number
  trend_score?: number
  trend?: LocalizedLabel
  category?: LocalizedLabel
  description?: string
  language?: string
  topics?: string[]
  created_date?: string
  last_push_date?: string
  url?: string
  homepage?: string
  agents?: string[]
  precision_signals?: string[]
  stale?: boolean
  verifies_citations?: boolean
  forks?: number
  open_issues?: number
  watchers?: number
  size_kb?: number
  default_branch?: string
  has_issues?: boolean
  has_wiki?: boolean
  has_discussions?: boolean
  license?: RepoLicense
  skills_count?: number
}

export interface RankingsMetadata {
  generated_at?: string
  min_stars?: number
  total?: number
  source?: string
  ranking?: string
  trend_window_days?: number
  long_window_days?: number
  history_retention_days?: number
  synced_at?: string
  upstream_url?: string
}

export interface RankingsResponse {
  metadata?: RankingsMetadata
  items?: SkillRepo[]
}

export interface RawHistoryPoint {
  date: string
  stars: number
}

export interface HistoryPoint {
  t: number
  y: number
}

export interface HistoryResponse {
  metadata?: {
    series_points?: number
    repos?: number
    window_days?: number
    synced_at?: string
    upstream_url?: string
  }
  series?: Record<string, RawHistoryPoint[]>
}

export interface FeaturedPick {
  repo: string
  featured?: boolean
  badge?: string
  beiapi_recommended_models?: string[]
  beiapi_use_case?: string
  install_hint?: string
}

export interface FeaturedResponse {
  metadata?: {
    version?: number
    curator?: string
    description?: string
  }
  items?: FeaturedPick[]
}

export interface CategorySummary {
  id: string
  zh: string
  en: string
  count: number
}

export interface AcademicSkillsDataset {
  repos: SkillRepo[]
  seriesByRepo: Map<string, HistoryPoint[]>
  featuredByRepo: Map<string, FeaturedPick>
  categories: CategorySummary[]
  platforms: string[]
  searchIndex: Map<string, string>
  snapshotTime: number
  snapshotDay: number
  hasFeaturedData: boolean
}

export type QuickFilterKey = 'featured' | 'hot' | 'active' | 'citations'

export type SortKey =
  | 'rank'
  | 'trend_score'
  | 'star_delta_7d'
  | 'star_delta_30d'
  | 'skills_count'
  | 'stars'
  | 'last_push_date'

export type ViewMode = 'table' | 'card'
