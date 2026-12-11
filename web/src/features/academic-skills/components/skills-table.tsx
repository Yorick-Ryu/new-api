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
import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { MAX_COMPARE_REPOS } from '../constants'
import { formatSignedNumber, splitRepoName } from '../lib/utils'
import type { FeaturedPick, HistoryPoint, SkillRepo } from '../types'
import { RepoTags } from './repo-tags'
import { Sparkline } from './sparkline'

interface SkillsTableProps {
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

export function SkillsTable(props: SkillsTableProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  return (
    <div className='bg-card overflow-hidden rounded-lg border'>
      <Table aria-label={t('academicSkills.table.ariaLabel')}>
        <TableHeader>
          <TableRow className='bg-muted/40 hover:bg-muted/40'>
            <TableHead className='w-16 py-3 pl-4 pr-3 sm:pl-5'>
              {t('academicSkills.table.rank')}
            </TableHead>
            <TableHead className='min-w-[280px] px-4 py-3'>
              {t('academicSkills.table.repository')}
            </TableHead>
            <TableHead className='w-32 px-4 py-3 text-right'>
              {t('academicSkills.table.stars')}
            </TableHead>
            <TableHead className='w-28 px-4 py-3'>
              {t('academicSkills.table.trend7d')}
            </TableHead>
            <TableHead className='w-24 py-3 pl-4 pr-5 text-right'>
              {t('academicSkills.table.skills')}
            </TableHead>
            <TableHead className='w-32 py-3 pl-5 pr-4'>
              {t('academicSkills.table.lastPush')}
            </TableHead>
            <TableHead className='w-36 py-3 pl-4 pr-4 text-right whitespace-nowrap sm:pr-5'>
              {t('academicSkills.table.actions')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.repos.map((repo) => {
            const { owner, name } = splitRepoName(repo.repo)
            const isFavorite = props.favorites.has(repo.repo)
            const isCompared = props.compareSet.has(repo.repo)
            const compareDisabled =
              !isCompared && props.compareSet.size >= MAX_COMPARE_REPOS
            const featuredPick = props.featuredByRepo.get(repo.repo)

            return (
              <TableRow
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
                className='cursor-pointer align-top'
              >
                <TableCell className='py-3.5 pl-4 pr-3 sm:pl-5'>
                  <span
                    className={cn(
                      'font-mono text-xs font-semibold tabular-nums',
                      repo.rank <= 3
                        ? 'text-primary'
                        : 'text-muted-foreground'
                    )}
                  >
                    #{repo.rank}
                  </span>
                </TableCell>

                <TableCell className='px-4 py-3.5 whitespace-normal'>
                  <div className='space-y-1.5'>
                    <button
                      type='button'
                      onClick={() => props.onSelectRepo(repo.repo)}
                      className='hover:text-primary text-left text-sm font-semibold tracking-tight transition-colors'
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
                  </div>
                </TableCell>

                <TableCell className='px-4 py-3.5 text-right'>
                  <div
                    className='flex flex-col items-end font-mono tabular-nums'
                    title={t('academicSkills.metrics.delta1dTooltip', {
                      delta: formatSignedNumber(repo.star_delta_1d, locale),
                    })}
                  >
                    <span className='text-foreground text-sm font-semibold'>
                      {formatNumber(repo.stars, locale)}
                    </span>
                    <span
                      className={cn(
                        'text-[11px]',
                        getDeltaClassName(repo.star_delta_7d)
                      )}
                    >
                      {formatSignedNumber(repo.star_delta_7d, locale)} / 7d
                    </span>
                  </div>
                </TableCell>

                <TableCell className='px-4 py-3.5'>
                  <Sparkline
                    points={props.seriesByRepo.get(repo.repo)}
                    snapshotDay={props.snapshotDay}
                  />
                </TableCell>

                <TableCell className='py-3.5 pl-4 pr-5 text-right font-mono text-xs tabular-nums'>
                  {repo.skills_count != null
                    ? formatNumber(repo.skills_count, locale)
                    : '—'}
                </TableCell>

                <TableCell className='text-muted-foreground py-3.5 pl-5 pr-4 font-mono text-xs whitespace-nowrap tabular-nums'>
                  {repo.last_push_date || '—'}
                </TableCell>

                <TableCell className='py-3.5 pl-4 pr-4 whitespace-nowrap sm:pr-5'>
                  <div className='flex items-center justify-end gap-3'>
                    <Button
                      type='button'
                      size='icon'
                      variant='ghost'
                      aria-pressed={isFavorite}
                      aria-label={t('academicSkills.actions.favoriteRepo', {
                        repo: repo.repo,
                      })}
                      title={t('academicSkills.actions.favoriteRepo', {
                        repo: repo.repo,
                      })}
                      onClick={() => props.onToggleFavorite(repo.repo)}
                      className={cn(
                        'size-8',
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
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
