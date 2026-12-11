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
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  FolderKanban,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Terminal,
  TrendingUp,
  Zap,
} from 'lucide-react'
import { memo, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

import { MS_PER_DAY, QUICK_FILTER_OPTIONS } from '../constants'
import { getCategoryLabel, getPlatformLabel } from '../lib/utils'
import type {
  CategorySummary,
  FeaturedPick,
  QuickFilterKey,
  SkillRepo,
} from '../types'
import { CategoryIcon, PlatformIcon } from './skill-icons'

type FilterOption = {
  value: string
  label: string
  count?: number
  icon?: ReactNode
}

export interface SkillsSidebarProps {
  repos: SkillRepo[]
  featuredByRepo: Map<string, FeaturedPick>
  snapshotTime: number
  categories: CategorySummary[]
  category: string
  onCategoryChange: (category: string) => void
  platforms: string[]
  platform: string
  onPlatformChange: (platform: string) => void
  quickFilters: Set<QuickFilterKey>
  onToggleQuickFilter: (key: QuickFilterKey) => void
  favoritesOnly: boolean
  onToggleFavoritesOnly: () => void
  favoriteCount: number
  hasActiveFilters: boolean
  onClearFilters: () => void
  className?: string
}

function getQuickFilterIcon(key: QuickFilterKey): ReactNode {
  switch (key) {
    case 'featured':
      return <Sparkles className='size-3.5' aria-hidden='true' />
    case 'hot':
      return <TrendingUp className='size-3.5' aria-hidden='true' />
    case 'active':
      return <Clock className='size-3.5' aria-hidden='true' />
    case 'citations':
      return <CheckCircle2 className='size-3.5' aria-hidden='true' />
  }
}

function FilterChip(props: {
  option: FilterOption
  active: boolean
  onClick: () => void
}) {
  return (
    <Button
      type='button'
      variant={props.active ? 'secondary' : 'outline'}
      size='sm'
      onClick={props.onClick}
      aria-pressed={props.active}
      className='h-auto max-w-full gap-1.5 px-2 py-1 text-xs'
      title={props.option.label}
    >
      {props.option.icon && (
        <span className='inline-flex shrink-0 items-center'>
          {props.option.icon}
        </span>
      )}
      <span className='truncate'>{props.option.label}</span>
      {props.option.count != null && (
        <span
          className={cn(
            'rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums',
            props.active
              ? 'bg-background text-foreground'
              : 'bg-muted text-muted-foreground'
          )}
        >
          {props.option.count}
        </span>
      )}
    </Button>
  )
}

function FilterSection(props: {
  title: string
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <Collapsible
      defaultOpen
      className='border-border/70 border-b pb-3 last:border-b-0'
    >
      <CollapsibleTrigger className='group flex w-full items-center justify-between py-2.5 text-left'>
        <span className='text-foreground flex items-center gap-1.5 text-sm font-semibold'>
          {props.icon}
          <span>{props.title}</span>
        </span>
        <ChevronDown className='text-muted-foreground size-4 transition-transform group-data-[panel-open]:rotate-180' />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className='flex flex-wrap gap-1.5'>{props.children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export const SkillsSidebar = memo(function SkillsSidebar(
  props: SkillsSidebarProps
) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage || i18n.language

  const counts = useMemo(() => {
    const platforms = new Map<string, number>()
    let featured = 0
    let hot = 0
    let active = 0
    let citations = 0

    for (const repo of props.repos) {
      if (props.featuredByRepo.has(repo.repo)) featured += 1
      if (repo.trend?.id === 'hot') hot += 1
      if (repo.verifies_citations === true) citations += 1

      const pushTime = Date.parse(repo.last_push_date ?? '')
      const age = props.snapshotTime - pushTime
      if (Number.isFinite(age) && age >= 0 && age <= 7 * MS_PER_DAY) {
        active += 1
      }

      const agents = Array.isArray(repo.agents) ? repo.agents : []
      for (const agent of new Set(agents)) {
        platforms.set(agent, (platforms.get(agent) ?? 0) + 1)
      }
    }

    return {
      platforms,
      quick: {
        featured,
        hot,
        active,
        citations,
      },
    }
  }, [props.featuredByRepo, props.repos, props.snapshotTime])

  const categoryOptions: FilterOption[] = [
    {
      value: '',
      label: t('academicSkills.filters.allCategories'),
      count: props.repos.length,
      icon: <CategoryIcon categoryId='all' />,
    },
    ...props.categories.map((item) => ({
      value: item.id,
      label: getCategoryLabel(item, language),
      count: item.count,
      icon: <CategoryIcon categoryId={item.id} />,
    })),
  ]

  const platformOptions: FilterOption[] = [
    {
      value: '',
      label: t('academicSkills.filters.allPlatforms'),
      count: props.repos.length,
      icon: <PlatformIcon platform='all' size={14} />,
    },
    ...props.platforms
      .map((item) => ({
        value: item,
        label: getPlatformLabel(item),
        count: counts.platforms.get(item) ?? 0,
        icon: <PlatformIcon platform={item} size={14} />,
      }))
      .sort((a, b) => b.count - a.count),
  ]

  return (
    <aside className={cn('bg-card rounded-lg border p-3', props.className)}>
      <div className='mb-2.5 flex items-center justify-between gap-2'>
        <div>
          <h2 className='text-foreground flex items-center gap-1.5 text-sm font-bold'>
            <SlidersHorizontal
              className='text-muted-foreground size-4 shrink-0'
              aria-hidden='true'
            />
            <span>{t('Filter')}</span>
          </h2>
          <p className='text-muted-foreground mt-1 text-xs'>
            {t('academicSkills.sidebar.description')}
          </p>
        </div>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={props.onClearFilters}
          disabled={!props.hasActiveFilters}
          className='h-7 gap-1.5 px-2 text-xs'
        >
          <RotateCcw className='size-3.5' aria-hidden='true' />
          {t('Reset')}
        </Button>
      </div>

      {props.hasActiveFilters && (
        <Badge variant='secondary' className='mb-3'>
          {t('Filters active')}
        </Badge>
      )}

      <div className='space-y-1'>
        <FilterSection
          title={t('academicSkills.sidebar.quickFilters')}
          icon={
            <Zap
              className='text-muted-foreground size-3.5 shrink-0'
              aria-hidden='true'
            />
          }
        >
          {QUICK_FILTER_OPTIONS.map((option) => {
            const isActive = props.quickFilters.has(option.key)
            return (
              <FilterChip
                key={option.key}
                option={{
                  value: option.key,
                  label: t(option.labelKey),
                  count: counts.quick[option.key],
                  icon: getQuickFilterIcon(option.key),
                }}
                active={isActive}
                onClick={() => props.onToggleQuickFilter(option.key)}
              />
            )
          })}
          <FilterChip
            option={{
              value: 'favoritesOnly',
              label: t('academicSkills.quickFilters.favoritesOnly'),
              count: props.favoriteCount,
              icon: (
                <Star
                  className={cn(
                    'size-3.5',
                    props.favoritesOnly && 'fill-current'
                  )}
                  aria-hidden='true'
                />
              ),
            }}
            active={props.favoritesOnly}
            onClick={props.onToggleFavoritesOnly}
          />
        </FilterSection>

        <FilterSection
          title={t('academicSkills.sidebar.categories')}
          icon={
            <FolderKanban
              className='text-muted-foreground size-3.5 shrink-0'
              aria-hidden='true'
            />
          }
        >
          {categoryOptions.map((option) => (
            <FilterChip
              key={option.value || 'all-categories'}
              option={option}
              active={props.category === option.value}
              onClick={() => props.onCategoryChange(option.value)}
            />
          ))}
        </FilterSection>

        <FilterSection
          title={t('academicSkills.sidebar.platforms')}
          icon={
            <Terminal
              className='text-muted-foreground size-3.5 shrink-0'
              aria-hidden='true'
            />
          }
        >
          {platformOptions.map((option) => (
            <FilterChip
              key={option.value || 'all-platforms'}
              option={option}
              active={props.platform === option.value}
              onClick={() => props.onPlatformChange(option.value)}
            />
          ))}
        </FilterSection>
      </div>
    </aside>
  )
})
