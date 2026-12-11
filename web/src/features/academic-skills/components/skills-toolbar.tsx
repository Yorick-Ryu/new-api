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
import { ArrowUpDown, Check, Filter } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTableViewModeToggle } from '@/components/data-table'
import {
  sideDrawerContentClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { SORT_OPTIONS } from '../constants'
import type {
  CategorySummary,
  FeaturedPick,
  QuickFilterKey,
  SkillRepo,
  SortKey,
  ViewMode,
} from '../types'
import { SkillsSidebar } from './skills-sidebar'

export interface SkillsToolbarProps {
  filteredCount: number
  totalCount: number
  sort: SortKey
  onSortChange: (value: SortKey) => void
  viewMode: ViewMode
  onViewModeChange: (value: ViewMode) => void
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
  hasSidebarFilters: boolean
  activeFilterCount: number
  onClearSidebarFilters: () => void
}

export function SkillsToolbar(props: SkillsToolbarProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const selectedSortOption = SORT_OPTIONS.find(
    (option) => option.value === props.sort
  )
  const selectedSortLabel = selectedSortOption
    ? t(selectedSortOption.labelKey)
    : t('Sort')

  return (
    <div className='bg-card rounded-lg border p-3'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-2'>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => setMobileFiltersOpen(true)}
            className='gap-1.5 xl:hidden'
          >
            <Filter className='size-4' aria-hidden='true' />
            {t('Filter')}
            {props.activeFilterCount > 0 && (
              <Badge className='ml-0.5 size-5 justify-center p-0 text-[10px]'>
                {props.activeFilterCount}
              </Badge>
            )}
          </Button>

          <div
            role='status'
            className='text-muted-foreground flex items-baseline gap-1 text-sm'
          >
            <span className='text-foreground font-mono font-semibold tabular-nums'>
              {formatNumber(props.filteredCount, locale)}
            </span>
            <span>
              {props.filteredCount === 1
                ? t('academicSkills.toolbar.repoSingular')
                : t('academicSkills.toolbar.repoPlural')}
            </span>
            {props.filteredCount !== props.totalCount && (
              <span className='text-muted-foreground/60 font-mono text-xs tabular-nums'>
                / {formatNumber(props.totalCount, locale)}
              </span>
            )}
          </div>
        </div>

        <div className='flex min-w-0 flex-wrap items-center gap-2'>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger
              render={
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  aria-label={t('academicSkills.filters.sortAria')}
                  className='h-8 gap-1.5 px-3 text-xs'
                />
              }
            >
              <ArrowUpDown className='size-3.5' aria-hidden='true' />
              <span>{selectedSortLabel}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-44'>
              <DropdownMenuGroup>
                {SORT_OPTIONS.map((option) => (
                  <DropdownMenuItem
                    key={option.value}
                    onClick={() => props.onSortChange(option.value)}
                    className='gap-2'
                  >
                    <Check
                      className={cn(
                        'size-4 shrink-0',
                        props.sort === option.value
                          ? 'opacity-100'
                          : 'opacity-0'
                      )}
                      aria-hidden='true'
                    />
                    {t(option.labelKey)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <DataTableViewModeToggle
            value={props.viewMode}
            onChange={props.onViewModeChange}
          />
        </div>
      </div>

      <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <SheetContent
          side='left'
          className={sideDrawerContentClassName('sm:max-w-md')}
        >
          <SheetHeader className={sideDrawerHeaderClassName()}>
            <SheetTitle>{t('Filter')}</SheetTitle>
            <SheetDescription>
              {t('academicSkills.sidebar.description')}
            </SheetDescription>
          </SheetHeader>
          <div className={sideDrawerFormClassName('gap-0')}>
            <SkillsSidebar
              repos={props.repos}
              featuredByRepo={props.featuredByRepo}
              snapshotTime={props.snapshotTime}
              categories={props.categories}
              category={props.category}
              onCategoryChange={props.onCategoryChange}
              platforms={props.platforms}
              platform={props.platform}
              onPlatformChange={props.onPlatformChange}
              quickFilters={props.quickFilters}
              onToggleQuickFilter={props.onToggleQuickFilter}
              favoritesOnly={props.favoritesOnly}
              onToggleFavoritesOnly={props.onToggleFavoritesOnly}
              favoriteCount={props.favoriteCount}
              hasActiveFilters={props.hasSidebarFilters}
              onClearFilters={props.onClearSidebarFilters}
              className='border-0 bg-transparent p-0 shadow-none'
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
