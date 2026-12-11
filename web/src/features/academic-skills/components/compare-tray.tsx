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
import { GitCompareArrows, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import type { SkillRepo } from '../types'

interface CompareTrayProps {
  repos: SkillRepo[]
  onRemove: (repoName: string) => void
  onClear: () => void
  onOpenCompare: () => void
}

export function CompareTray(props: CompareTrayProps) {
  const { t } = useTranslation()

  if (props.repos.length === 0) return null

  return (
    <aside
      aria-label={t('academicSkills.compare.trayAria')}
      className='bg-background/95 border-border/80 fixed inset-x-0 bottom-0 z-40 border-t shadow-lg backdrop-blur-xl'
    >
      <div className='mx-auto flex w-full max-w-[1800px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 xl:px-8'>
        <div className='flex min-w-0 flex-1 flex-wrap items-center gap-1.5'>
          {props.repos.map((repo) => (
            <Badge
              key={repo.repo}
              variant='secondary'
              className='max-w-[220px] gap-1 py-1 pr-1 pl-2.5 font-mono text-xs'
            >
              <span className='truncate' title={repo.repo}>
                {repo.repo}
              </span>
              <button
                type='button'
                onClick={() => props.onRemove(repo.repo)}
                aria-label={t('academicSkills.compare.removeRepo', {
                  repo: repo.repo,
                })}
                className='hover:bg-muted-foreground/20 inline-flex size-4 shrink-0 items-center justify-center rounded-full transition-colors'
              >
                <X className='size-3' aria-hidden='true' />
              </button>
            </Badge>
          ))}
        </div>

        <div className='flex shrink-0 items-center gap-2'>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={props.onClear}
          >
            {t('academicSkills.compare.clear')}
          </Button>
          <Button
            type='button'
            size='sm'
            onClick={props.onOpenCompare}
            className='gap-1.5'
          >
            <GitCompareArrows className='size-4' aria-hidden='true' />
            <span>
              {t('academicSkills.compare.openButton', {
                count: props.repos.length,
              })}
            </span>
          </Button>
        </div>
      </div>
    </aside>
  )
}
