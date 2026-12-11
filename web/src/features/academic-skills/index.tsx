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
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { PublicLayout } from '@/components/layout'
import { PublicFooter } from '@/components/layout/components/public-footer'
import { LoadingState } from '@/components/loading-state'
import { PageTransition } from '@/components/page-transition'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { CompareDialog } from './components/compare-dialog'
import { CompareTray } from './components/compare-tray'
import { SkillDetailSheet } from './components/skill-detail-sheet'
import { SkillsCardGrid } from './components/skills-card-grid'
import { SkillsSearchBar } from './components/skills-search-bar'
import { SkillsSidebar } from './components/skills-sidebar'
import { SkillsTable } from './components/skills-table'
import { SkillsToolbar } from './components/skills-toolbar'
import { StatsStrip } from './components/stats-strip'
import { UPSTREAM_REPO_URL, UPSTREAM_SITE_URL } from './constants'
import { useAcademicSkills } from './hooks/use-academic-skills'

export function AcademicSkills() {
  const { t } = useTranslation()
  const state = useAcademicSkills()

  const renderResults = () => {
    if (state.isLoading) {
      return (
        <LoadingState message={t('academicSkills.status.loading')} size='md' />
      )
    }

    if (state.isError || !state.dataset) {
      return (
        <ErrorState
          title={t('academicSkills.status.errorTitle')}
          description={t('academicSkills.status.errorDescription')}
          onRetry={() => {
            void state.refetch()
          }}
        />
      )
    }

    if (state.filteredRepos.length === 0) {
      return (
        <EmptyState
          bordered
          title={t('academicSkills.status.emptyTitle')}
          description={t('academicSkills.status.emptyDescription')}
          action={
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={state.resetFilters}
            >
              {t('academicSkills.filters.reset')}
            </Button>
          }
        />
      )
    }

    if (state.viewMode === 'card') {
      return (
        <SkillsCardGrid
          repos={state.filteredRepos}
          seriesByRepo={state.dataset.seriesByRepo}
          featuredByRepo={state.dataset.featuredByRepo}
          snapshotDay={state.dataset.snapshotDay}
          favorites={state.favorites}
          compareSet={state.compareSet}
          onSelectRepo={state.setSelectedRepoName}
          onToggleFavorite={state.toggleFavorite}
          onToggleCompare={state.toggleCompare}
        />
      )
    }

    return (
      <SkillsTable
        repos={state.filteredRepos}
        seriesByRepo={state.dataset.seriesByRepo}
        featuredByRepo={state.dataset.featuredByRepo}
        snapshotDay={state.dataset.snapshotDay}
        favorites={state.favorites}
        compareSet={state.compareSet}
        onSelectRepo={state.setSelectedRepoName}
        onToggleFavorite={state.toggleFavorite}
        onToggleCompare={state.toggleCompare}
      />
    )
  }

  const selectedFeaturedPick =
    state.selectedRepo && state.dataset
      ? state.dataset.featuredByRepo.get(state.selectedRepo.repo)
      : undefined

  return (
    <PublicLayout showMainContainer={false}>
      <div className='relative'>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-x-0 top-0 h-[600px] opacity-20 dark:opacity-[0.10]'
          style={{
            background: [
              'radial-gradient(ellipse 60% 50% at 20% 20%, oklch(0.72 0.18 250 / 80%) 0%, transparent 70%)',
              'radial-gradient(ellipse 50% 40% at 80% 15%, oklch(0.65 0.15 200 / 60%) 0%, transparent 70%)',
              'radial-gradient(ellipse 40% 35% at 50% 70%, oklch(0.70 0.12 280 / 40%) 0%, transparent 70%)',
            ].join(', '),
            maskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 40%, transparent 100%)',
          }}
        />

        <PageTransition
          className={cn(
            'relative mx-auto w-full max-w-[1800px] px-3 pt-16 pb-8 sm:px-6 sm:pt-20 sm:pb-10 xl:px-8',
            state.compareRepos.length > 0 && 'pb-28 sm:pb-28'
          )}
        >
          <header className='mx-auto mb-5 max-w-3xl pt-5 text-center sm:mb-8 sm:pt-10'>
            <h1 className='text-[clamp(2rem,5.5vw,3.5rem)] leading-[1.15] font-bold tracking-tight'>
              {t('Academic Skills Hub')}
            </h1>
            <p className='text-muted-foreground/80 mx-auto mt-3 max-w-2xl text-sm leading-relaxed sm:mt-4 sm:text-base'>
              {t('academicSkills.hero.subtitle')}
            </p>
            <SkillsSearchBar
              value={state.search}
              onChange={state.setSearch}
              onClear={state.clearSearch}
              inputRef={state.searchInputRef}
              className='mx-auto mt-4 max-w-2xl sm:mt-6'
            />
          </header>

          {state.dataset ? (
            <div className='space-y-4'>
              <StatsStrip
                totalRepos={state.dataset.repos.length}
                totalStars={state.totalStars}
                snapshotTime={state.dataset.snapshotTime}
                featuredCount={state.featuredCount}
              />

              <div className='grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]'>
              <SkillsSidebar
                repos={state.dataset.repos}
                featuredByRepo={state.dataset.featuredByRepo}
                snapshotTime={state.dataset.snapshotTime}
                categories={state.dataset.categories}
                category={state.category}
                onCategoryChange={state.setCategory}
                platforms={state.dataset.platforms}
                platform={state.platform}
                onPlatformChange={state.setPlatform}
                quickFilters={state.quickFilters}
                onToggleQuickFilter={state.toggleQuickFilter}
                favoritesOnly={state.favoritesOnly}
                onToggleFavoritesOnly={state.toggleFavoritesOnly}
                favoriteCount={state.favoriteCount}
                hasActiveFilters={state.hasSidebarFilters}
                onClearFilters={state.clearSidebarFilters}
                className='hover-scrollbar sticky top-20 hidden max-h-[calc(100dvh-6rem)] self-start overflow-y-auto xl:block'
              />

              <main className='min-w-0 space-y-4'>
                <SkillsToolbar
                  filteredCount={state.filteredRepos.length}
                  totalCount={state.dataset.repos.length}
                  sort={state.sort}
                  onSortChange={state.setSort}
                  viewMode={state.viewMode}
                  onViewModeChange={state.setViewMode}
                  repos={state.dataset.repos}
                  featuredByRepo={state.dataset.featuredByRepo}
                  snapshotTime={state.dataset.snapshotTime}
                  categories={state.dataset.categories}
                  category={state.category}
                  onCategoryChange={state.setCategory}
                  platforms={state.dataset.platforms}
                  platform={state.platform}
                  onPlatformChange={state.setPlatform}
                  quickFilters={state.quickFilters}
                  onToggleQuickFilter={state.toggleQuickFilter}
                  favoritesOnly={state.favoritesOnly}
                  onToggleFavoritesOnly={state.toggleFavoritesOnly}
                  favoriteCount={state.favoriteCount}
                  hasSidebarFilters={state.hasSidebarFilters}
                  activeFilterCount={state.activeFilterCount}
                  onClearSidebarFilters={state.clearSidebarFilters}
                />

                {renderResults()}
              </main>
              </div>
            </div>
          ) : (
            <main className='min-w-0'>{renderResults()}</main>
          )}

          <footer className='border-border/60 text-muted-foreground mt-10 space-y-1.5 border-t pt-6 text-center text-xs leading-relaxed'>
            <p className='flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1'>
              <span>{t('academicSkills.footer.dataSource')}</span>
              <a
                href={UPSTREAM_REPO_URL}
                target='_blank'
                rel='noopener noreferrer'
                className='text-foreground hover:text-primary inline-flex items-center gap-0.5 underline underline-offset-4 transition-colors'
              >
                <span>kael-odin/awesome-academic-research-skills</span>
              </a>
              <span>(MIT)</span>
              <span aria-hidden='true'>·</span>
              <a
                href={UPSTREAM_SITE_URL}
                target='_blank'
                rel='noopener noreferrer'
                className='text-foreground hover:text-primary inline-flex items-center gap-0.5 underline underline-offset-4 transition-colors'
              >
                <span>{t('academicSkills.footer.upstreamRanking')}</span>
                <ExternalLink className='size-3' aria-hidden='true' />
              </a>
            </p>
            <p>{t('academicSkills.footer.shortcuts')}</p>
            <p>{t('academicSkills.footer.disclaimer')}</p>
          </footer>
        </PageTransition>
      </div>

      <PublicFooter />

      <CompareTray
        repos={state.compareRepos}
        onRemove={state.removeCompare}
        onClear={state.clearCompare}
        onOpenCompare={() => state.setCompareOpen(true)}
      />

      {state.dataset && (
        <SkillDetailSheet
          repo={state.selectedRepo}
          featuredPick={selectedFeaturedPick}
          seriesByRepo={state.dataset.seriesByRepo}
          onOpenChange={(open) => {
            if (!open) state.setSelectedRepoName(null)
          }}
        />
      )}

      {state.dataset && (
        <CompareDialog
          open={state.compareOpen}
          onOpenChange={state.setCompareOpen}
          repos={state.compareRepos}
          seriesByRepo={state.dataset.seriesByRepo}
        />
      )}
    </PublicLayout>
  )
}
