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
import { ArrowRight, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { MAX_COMPARE_REPOS } from '../constants'
import { formatSignedNumber, splitRepoName } from '../lib/utils'
import type { FeaturedPick, HistoryPoint, SkillRepo } from '../types'
import { RepoTags } from './repo-tags'
import { Sparkline } from './sparkline'

interface SkillsCardGridProps {
  repos: SkillRepo[]
  seriesByRepo: Map<string, HistoryPoint[]>
  featuredByRepo: Map<string, FeaturedPick>
  snapshotDay: number
  favorites: Set<string>
  compareSet: Set<string>
  onSelectRepo: (repoName: string) => void
  onToggleFavorite: (repoName: string) => void
  onToggleCompare: (repoName: string) => void
}

function getDeltaClassName(delta?: number): string {
  if (delta != null && delta > 0) return 'text-success'
  if (delta != null && delta < 0) return 'text-destructive'
  return 'text-muted-foreground'
}

export function SkillsCardGrid(props: SkillsCardGridProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  return (
    <div className='grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3'>
      {props.repos.map((repo) => {
        const { owner, name } = splitRepoName(repo.repo)
        const isFavorite = props.favorites.has(repo.repo)
        const isCompared = props.compareSet.has(repo.repo)
        const compareDisabled =
          !isCompared && props.compareSet.size >= MAX_COMPARE_REPOS
        const featuredPick = props.featuredByRepo.get(repo.repo)

        return (
          <Card
            key={repo.repo}
            onClick={(event) => {
              const target = event.target as HTMLElement | null
              if (
                target?.closest('a, button, input, label, [role="checkbox"]')
              ) {
                return
              }
              if (window.getSelection()?.toString()) return
              props.onSelectRepo(repo.repo)
            }}
            className='hover:ring-foreground/20 h-full min-w-0 cursor-pointer gap-3 rounded-lg transition-colors'
          >
            <CardHeader className='gap-2'>
              <div className='flex items-center justify-between gap-2'>
                <span
                  className={cn(
                    'font-mono text-xs font-semibold tabular-nums',
                    repo.rank <= 3 ? 'text-primary' : 'text-muted-foreground'
                  )}
                >
                  #{repo.rank}
                </span>

                <div className='flex items-center gap-2'>
                  <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    aria-pressed={isFavorite}
                    aria-label={t('academicSkills.actions.favoriteRepo', {
                      repo: repo.repo,
                    })}
                    onClick={() => props.onToggleFavorite(repo.repo)}
                    className={cn(
                      'size-7',
                      isFavorite && 'text-warning hover:text-warning'
                    )}
                  >
                    <Star
                      className={cn('size-4', isFavorite && 'fill-current')}
                      aria-hidden='true'
                    />
                  </Button>

                  <label
                    className={cn(
                      'text-muted-foreground inline-flex cursor-pointer items-center gap-1.5 text-xs select-none',
                      compareDisabled && 'cursor-not-allowed opacity-50'
                    )}
                    title={
                      compareDisabled
                        ? t('academicSkills.compare.maxLimit', {
                            max: MAX_COMPARE_REPOS,
                          })
                        : undefined
                    }
                  >
                    <Checkbox
                      checked={isCompared}
                      disabled={compareDisabled}
                      aria-label={t('academicSkills.actions.compareRepo', {
                        repo: repo.repo,
                      })}
                      onCheckedChange={() => props.onToggleCompare(repo.repo)}
                    />
                    <span>{t('academicSkills.actions.compare')}</span>
                  </label>
                </div>
              </div>

              <button
                type='button'
                onClick={() => props.onSelectRepo(repo.repo)}
                className='hover:text-primary text-left text-base font-semibold tracking-tight break-all transition-colors'
              >
                {owner && (
                  <span className='text-muted-foreground font-normal'>
                    {owner}
                  </span>
                )}
                <span>{name}</span>
              </button>

              {repo.description && (
                <p className='text-muted-foreground line-clamp-2 text-xs leading-relaxed'>
                  {repo.description}
                </p>
              )}

              <RepoTags repo={repo} featuredPick={featuredPick} />
            </CardHeader>

            <CardContent className='flex flex-1 flex-col gap-3'>
              <div className='bg-muted/30 border-border/50 grid grid-cols-3 gap-2 rounded-lg border p-2.5'>
                <div className='space-y-0.5'>
                  <div className='text-muted-foreground text-[11px]'>
                    {t('academicSkills.table.stars')}
                  </div>
                  <div className='text-foreground font-mono text-sm font-semibold tabular-nums'>
                    {formatNumber(repo.stars, locale)}
                  </div>
                  <div
                    className={cn(
                      'font-mono text-[11px] tabular-nums',
                      getDeltaClassName(repo.star_delta_7d)
                    )}
                  >
                    {formatSignedNumber(repo.star_delta_7d, locale)} / 7d
                  </div>
                </div>

                <div className='space-y-1'>
                  <div className='text-muted-foreground text-[11px]'>
                    {t('academicSkills.table.trend7d')}
                  </div>
                  <Sparkline
                    points={props.seriesByRepo.get(repo.repo)}
                    snapshotDay={props.snapshotDay}
                    className='w-full max-w-[80px]'
                  />
                </div>

                <div className='space-y-0.5 text-right'>
                  <div className='text-muted-foreground text-[11px]'>
                    {t('academicSkills.table.skills')}
                  </div>
                  <div className='text-foreground font-mono text-sm font-semibold tabular-nums'>
                    {repo.skills_count != null
                      ? formatNumber(repo.skills_count, locale)
                      : '—'}
                  </div>
                </div>
              </div>
            </CardContent>

            <CardFooter className='mt-auto border-0 bg-transparent pt-0'>
              <div className='border-border/60 flex w-full items-center justify-between border-t pt-2.5'>
                <span className='text-muted-foreground font-mono text-xs tabular-nums'>
                  {repo.last_push_date || '—'}
                </span>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={() => props.onSelectRepo(repo.repo)}
                  className='h-7 gap-1 px-2 text-xs'
                >
                  <span>{t('academicSkills.actions.viewDetails')}</span>
                  <ArrowRight className='size-3.5' aria-hidden='true' />
                </Button>
              </div>
            </CardFooter>
          </Card>
        )
      })}
    </div>
  )
}
