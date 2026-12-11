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
import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { academicSkillsQueryOptions } from '../api'
import {
  FAVORITES_ONLY_STORAGE_KEY,
  FAVORITES_STORAGE_KEY,
  MAX_COMPARE_REPOS,
} from '../constants'
import {
  filterAndSortRepos,
  parseCategoryFromHash,
  readBooleanFromStorage,
  readFavoritesFromStorage,
  writeBooleanToStorage,
  writeFavoritesToStorage,
} from '../lib/utils'
import type { QuickFilterKey, SkillRepo, SortKey, ViewMode } from '../types'

export function useAcademicSkills() {
  const query = useQuery(academicSkillsQueryOptions())
  const dataset = query.data

  const [rawCategory, setRawCategory] = useState<string>(() =>
    typeof window !== 'undefined'
      ? parseCategoryFromHash(window.location.hash)
      : ''
  )
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState('')
  const [sort, setSort] = useState<SortKey>('rank')
  const [quickFilters, setQuickFilters] = useState<Set<QuickFilterKey>>(
    () => new Set()
  )
  const [favorites, setFavorites] = useState<Set<string>>(() =>
    typeof window !== 'undefined'
      ? readFavoritesFromStorage(FAVORITES_STORAGE_KEY)
      : new Set()
  )
  const [favoritesOnly, setFavoritesOnlyState] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? readBooleanFromStorage(FAVORITES_ONLY_STORAGE_KEY)
      : false
  )
  const [viewMode, setViewMode] = useState<ViewMode>('table')
  const [selectedRepoName, setSelectedRepoName] = useState<string | null>(null)
  const [compareRepoNames, setCompareRepoNames] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const validCategoryIds = useMemo(() => {
    const ids = new Set<string>()
    if (!dataset) return ids
    for (const item of dataset.categories) {
      ids.add(item.id)
    }
    return ids
  }, [dataset])

  const category = useMemo(() => {
    if (!rawCategory) return ''
    if (!dataset) return rawCategory
    return validCategoryIds.has(rawCategory) ? rawCategory : ''
  }, [dataset, rawCategory, validCategoryIds])

  useEffect(() => {
    const onHashChange = () => {
      setRawCategory(parseCategoryFromHash(window.location.hash))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const setCategory = useCallback((nextCategory: string) => {
    setRawCategory(nextCategory)
    const nextHash = nextCategory
      ? `#cat=${encodeURIComponent(nextCategory)}`
      : ''
    if (window.location.hash !== nextHash) {
      window.history.pushState(
        null,
        '',
        `${window.location.pathname}${window.location.search}${nextHash}`
      )
    }
  }, [])

  const setFavoritesOnly = useCallback((nextValue: boolean) => {
    setFavoritesOnlyState(nextValue)
    writeBooleanToStorage(FAVORITES_ONLY_STORAGE_KEY, nextValue)
  }, [])

  const toggleFavoritesOnly = useCallback(() => {
    setFavoritesOnlyState((prev) => {
      const next = !prev
      writeBooleanToStorage(FAVORITES_ONLY_STORAGE_KEY, next)
      return next
    })
  }, [])

  const toggleFavorite = useCallback((repoName: string) => {
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(repoName)) {
        next.delete(repoName)
      } else {
        next.add(repoName)
      }
      writeFavoritesToStorage(FAVORITES_STORAGE_KEY, next)
      return next
    })
  }, [])

  const toggleQuickFilter = useCallback((filterKey: QuickFilterKey) => {
    setQuickFilters((prev) => {
      const next = new Set(prev)
      if (next.has(filterKey)) {
        next.delete(filterKey)
      } else {
        next.add(filterKey)
      }
      return next
    })
  }, [])

  const toggleCompare = useCallback((repoName: string) => {
    setCompareRepoNames((prev) => {
      if (prev.includes(repoName)) {
        return prev.filter((item) => item !== repoName)
      }
      if (prev.length >= MAX_COMPARE_REPOS) {
        return prev
      }
      return [...prev, repoName]
    })
  }, [])

  const removeCompare = useCallback((repoName: string) => {
    setCompareRepoNames((prev) => prev.filter((item) => item !== repoName))
  }, [])

  const clearCompare = useCallback(() => {
    setCompareRepoNames([])
    setCompareOpen(false)
  }, [])

  const clearSearch = useCallback(() => {
    setSearch('')
  }, [])

  const clearSidebarFilters = useCallback(() => {
    setPlatform('')
    setQuickFilters(new Set())
    setFavoritesOnly(false)
    setCategory('')
  }, [setCategory, setFavoritesOnly])

  const resetFilters = useCallback(() => {
    setSearch('')
    setPlatform('')
    setSort('rank')
    setQuickFilters(new Set())
    setFavoritesOnly(false)
    setCategory('')
  }, [setCategory, setFavoritesOnly])

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (category) count += 1
    if (platform) count += 1
    count += quickFilters.size
    if (favoritesOnly) count += 1
    return count
  }, [category, favoritesOnly, platform, quickFilters.size])

  const hasSidebarFilters = activeFilterCount > 0

  const hasActiveFilters = useMemo(() => {
    return (
      hasSidebarFilters || Boolean(search.trim()) || sort !== 'rank'
    )
  }, [hasSidebarFilters, search, sort])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.repeat ||
        event.isComposing
      ) {
        return
      }
      if (selectedRepoName != null || compareOpen) {
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target?.isContentEditable ||
        target?.closest('input, textarea, select, [role="textbox"]')
      ) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === '/') {
        event.preventDefault()
        searchInputRef.current?.focus()
      } else if (key === 'v') {
        event.preventDefault()
        setViewMode((prev) => (prev === 'table' ? 'card' : 'table'))
      } else if (key === 'f') {
        event.preventDefault()
        toggleFavoritesOnly()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [compareOpen, selectedRepoName, toggleFavoritesOnly])

  const filteredRepos = useMemo<SkillRepo[]>(() => {
    if (!dataset) return []
    return filterAndSortRepos(dataset, {
      category,
      platform,
      search,
      quickFilters,
      favoritesOnly,
      favorites,
      sort,
    })
  }, [
    category,
    dataset,
    favorites,
    favoritesOnly,
    platform,
    quickFilters,
    search,
    sort,
  ])

  const favoriteCount = useMemo(() => {
    if (!dataset) return 0
    return dataset.repos.filter((repo) => favorites.has(repo.repo)).length
  }, [dataset, favorites])

  const totalStars = useMemo(() => {
    if (!dataset) return 0
    return dataset.repos.reduce((sum, repo) => sum + (repo.stars || 0), 0)
  }, [dataset])

  const featuredCount = useMemo(() => {
    if (!dataset || !dataset.hasFeaturedData) return null
    return dataset.repos.filter((repo) =>
      dataset.featuredByRepo.has(repo.repo)
    ).length
  }, [dataset])

  const selectedRepo = useMemo<SkillRepo | null>(() => {
    if (!dataset || !selectedRepoName) return null
    return (
      dataset.repos.find((repo) => repo.repo === selectedRepoName) ?? null
    )
  }, [dataset, selectedRepoName])

  const compareRepos = useMemo<SkillRepo[]>(() => {
    if (!dataset || compareRepoNames.length === 0) return []
    const byName = new Map(dataset.repos.map((repo) => [repo.repo, repo]))
    const result: SkillRepo[] = []
    for (const name of compareRepoNames) {
      const repo = byName.get(name)
      if (repo) result.push(repo)
    }
    return result
  }, [compareRepoNames, dataset])

  const compareSet = useMemo(
    () => new Set(compareRepoNames),
    [compareRepoNames]
  )

  return {
    dataset,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    category,
    setCategory,
    search,
    setSearch,
    searchInputRef,
    platform,
    setPlatform,
    sort,
    setSort,
    quickFilters,
    toggleQuickFilter,
    favorites,
    favoritesOnly,
    toggleFavoritesOnly,
    toggleFavorite,
    favoriteCount,
    viewMode,
    setViewMode,
    hasActiveFilters,
    hasSidebarFilters,
    activeFilterCount,
    clearSearch,
    clearSidebarFilters,
    resetFilters,
    filteredRepos,
    totalStars,
    featuredCount,
    selectedRepo,
    setSelectedRepoName,
    compareRepos,
    compareSet,
    compareOpen,
    setCompareOpen,
    toggleCompare,
    removeCompare,
    clearCompare,
  }
}
