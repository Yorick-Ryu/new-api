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
import dayjs from '@/lib/dayjs'
import { formatNumber } from '@/lib/format'

import { MS_PER_DAY, PLATFORM_LABELS } from '../constants'
import type {
  AcademicSkillsDataset,
  CategorySummary,
  FeaturedPick,
  FeaturedResponse,
  HistoryPoint,
  HistoryResponse,
  LocalizedLabel,
  QuickFilterKey,
  RankingsResponse,
  SkillRepo,
  SortKey,
} from '../types'

export function getPlatformLabel(id: string): string {
  return PLATFORM_LABELS[id] ?? id
}

export function safeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href
    }
    return null
  } catch {
    return null
  }
}

export function utcDay(date?: string | null): number {
  if (!date) return Number.NaN
  return Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`)
}

export function isoDay(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return '—'
  return new Date(timestamp).toISOString().slice(0, 10)
}

export function formatLocalDay(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return '—'
  return dayjs(timestamp).format('YYYY-MM-DD')
}

export function isChineseLanguage(language?: string): boolean {
  if (!language) return false
  const normalized = language.toLowerCase()
  return normalized.startsWith('zh')
}

export function getLocalizedLabel(
  item: LocalizedLabel | undefined,
  language?: string
): string {
  if (!item) return '—'
  if (isChineseLanguage(language)) {
    return item.zh || item.en || item.id
  }
  return item.en || item.zh || item.id
}

export function getCategoryLabel(
  category: CategorySummary,
  language?: string
): string {
  if (isChineseLanguage(language)) {
    return category.zh || category.en || category.id
  }
  return category.en || category.zh || category.id
}

export function formatSignedNumber(
  value: number | null | undefined,
  locale?: Intl.LocalesArgument
): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const formatted = formatNumber(value, locale)
  if (value > 0) return `+${formatted}`
  return formatted
}

export function formatLicense(repo: SkillRepo): string {
  const spdx = repo.license?.spdx_id
  if (spdx && spdx !== 'NOASSERTION') return spdx
  return repo.license?.name || '—'
}

export function splitRepoName(fullName: string): {
  owner: string
  name: string
} {
  const slashIndex = fullName.indexOf('/')
  if (slashIndex === -1) {
    return { owner: '', name: fullName }
  }
  return {
    owner: fullName.slice(0, slashIndex + 1),
    name: fullName.slice(slashIndex + 1),
  }
}

export function buildDataset(
  rankings: RankingsResponse,
  history: HistoryResponse | null,
  featured: FeaturedResponse | null
): AcademicSkillsDataset {
  const repos = Array.isArray(rankings.items)
    ? rankings.items.filter(
        (item): item is SkillRepo =>
          Boolean(item) && typeof item.repo === 'string'
      )
    : []

  const snapshotTime = Date.parse(rankings.metadata?.generated_at ?? '')
  const snapshotDay = Number.isFinite(snapshotTime)
    ? Math.floor(snapshotTime / MS_PER_DAY) * MS_PER_DAY
    : Number.NaN

  const seriesByRepo = new Map<string, HistoryPoint[]>()
  if (history?.series) {
    for (const [repoName, points] of Object.entries(history.series)) {
      if (!Array.isArray(points)) continue
      const parsed = points
        .filter(
          (point) =>
            point != null &&
            Number.isFinite(point.stars) &&
            Number.isFinite(utcDay(point.date))
        )
        .map((point) => ({ t: utcDay(point.date), y: point.stars }))
        .sort((a, b) => a.t - b.t)
      if (parsed.length > 0) {
        seriesByRepo.set(repoName, parsed)
      }
    }
  }

  const featuredByRepo = new Map<string, FeaturedPick>()
  const hasFeaturedData = Array.isArray(featured?.items)
  if (hasFeaturedData && featured?.items) {
    for (const entry of featured.items) {
      if (entry?.featured === true && typeof entry.repo === 'string') {
        featuredByRepo.set(entry.repo, entry)
      }
    }
  }

  const categoryMap = new Map<string, CategorySummary>()
  const platformSet = new Set<string>()
  const searchIndex = new Map<string, string>()

  for (const repo of repos) {
    const category = repo.category
    if (category?.id) {
      const existing = categoryMap.get(category.id)
      if (existing) {
        existing.count += 1
      } else {
        categoryMap.set(category.id, {
          id: category.id,
          zh: category.zh || category.id,
          en: category.en || category.zh || category.id,
          count: 1,
        })
      }
    }

    const agents = Array.isArray(repo.agents) ? repo.agents : []
    for (const agent of agents) {
      platformSet.add(agent)
    }

    const pick = featuredByRepo.get(repo.repo)
    const tokens = [
      repo.repo,
      repo.description,
      ...(Array.isArray(repo.topics) ? repo.topics : []),
      ...agents,
      ...agents.map(getPlatformLabel),
      category?.id,
      category?.zh,
      category?.en,
      pick?.badge,
      pick?.beiapi_use_case,
      pick ? '小北精选 featured' : '',
    ]
    searchIndex.set(
      repo.repo,
      tokens.filter(Boolean).join(' ').toLowerCase()
    )
  }

  return {
    repos,
    seriesByRepo,
    featuredByRepo,
    categories: [...categoryMap.values()],
    platforms: [...platformSet.values()],
    searchIndex,
    snapshotTime,
    snapshotDay,
    hasFeaturedData,
  }
}

export interface FilterCriteria {
  category: string
  platform: string
  search: string
  quickFilters: Set<QuickFilterKey>
  favoritesOnly: boolean
  favorites: Set<string>
  sort: SortKey
}

export function filterAndSortRepos(
  dataset: AcademicSkillsDataset,
  criteria: FilterCriteria
): SkillRepo[] {
  const terms = criteria.search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)

  const filtered = dataset.repos.filter((repo) => {
    if (criteria.category && repo.category?.id !== criteria.category) {
      return false
    }
    if (criteria.platform) {
      const agents = Array.isArray(repo.agents) ? repo.agents : []
      if (!agents.includes(criteria.platform)) return false
    }
    if (criteria.favoritesOnly && !criteria.favorites.has(repo.repo)) {
      return false
    }
    if (
      criteria.quickFilters.has('featured') &&
      !dataset.featuredByRepo.has(repo.repo)
    ) {
      return false
    }
    if (criteria.quickFilters.has('hot') && repo.trend?.id !== 'hot') {
      return false
    }
    if (criteria.quickFilters.has('active')) {
      const pushTime = Date.parse(repo.last_push_date ?? '')
      const age = dataset.snapshotTime - pushTime
      if (!Number.isFinite(age) || age < 0 || age > 7 * MS_PER_DAY) {
        return false
      }
    }
    if (
      criteria.quickFilters.has('citations') &&
      repo.verifies_citations !== true
    ) {
      return false
    }
    if (terms.length > 0) {
      const haystack = dataset.searchIndex.get(repo.repo) ?? ''
      for (const term of terms) {
        if (!haystack.includes(term)) return false
      }
    }
    return true
  })

  const sorted = [...filtered]
  sorted.sort((a, b) => {
    if (criteria.sort === 'last_push_date') {
      const cmp = (b.last_push_date ?? '').localeCompare(a.last_push_date ?? '')
      return cmp !== 0 ? cmp : a.rank - b.rank
    }
    if (criteria.sort === 'rank') {
      return a.rank - b.rank
    }
    const valA = a[criteria.sort] ?? Number.NEGATIVE_INFINITY
    const valB = b[criteria.sort] ?? Number.NEGATIVE_INFINITY
    if (valB !== valA) return valB - valA
    return a.rank - b.rank
  })

  return sorted
}

export function parseCategoryFromHash(hash: string): string {
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash
  return new URLSearchParams(cleaned).get('cat') ?? ''
}

export function readFavoritesFromStorage(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(
      parsed.filter((item): item is string => typeof item === 'string')
    )
  } catch {
    return new Set()
  }
}

export function writeFavoritesToStorage(
  key: string,
  favorites: Set<string>
): void {
  try {
    window.localStorage.setItem(key, JSON.stringify([...favorites]))
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function readBooleanFromStorage(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

export function writeBooleanToStorage(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, String(value))
  } catch {
    // Ignore storage quota or private mode errors
  }
}
