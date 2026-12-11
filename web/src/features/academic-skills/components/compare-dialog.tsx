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
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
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

import {
  formatLicense,
  formatSignedNumber,
  getLocalizedLabel,
  getPlatformLabel,
} from '../lib/utils'
import type { HistoryPoint, SkillRepo } from '../types'
import { HistoryChart } from './history-chart'

interface CompareDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  repos: SkillRepo[]
  seriesByRepo: Map<string, HistoryPoint[]>
}

export function CompareDialog(props: CompareDialogProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage || i18n.language
  const locale = toIntlLocale(language)

  if (props.repos.length === 0) return null

  const rows: Array<{
    label: string
    values: string[]
  }> = [
    {
      label: t('academicSkills.sort.rank'),
      values: props.repos.map((repo) => `#${repo.rank}`),
    },
    {
      label: t('academicSkills.table.stars'),
      values: props.repos.map((repo) => formatNumber(repo.stars, locale)),
    },
    {
      label: t('academicSkills.metrics.delta7d'),
      values: props.repos.map((repo) =>
        formatSignedNumber(repo.star_delta_7d, locale)
      ),
    },
    {
      label: t('academicSkills.metrics.delta30d'),
      values: props.repos.map((repo) =>
        formatSignedNumber(repo.star_delta_30d, locale)
      ),
    },
    {
      label: t('academicSkills.metrics.forks'),
      values: props.repos.map((repo) =>
        repo.forks != null ? formatNumber(repo.forks, locale) : '—'
      ),
    },
    {
      label: t('academicSkills.table.skills'),
      values: props.repos.map((repo) =>
        repo.skills_count != null
          ? formatNumber(repo.skills_count, locale)
          : '—'
      ),
    },
    {
      label: t('academicSkills.metrics.license'),
      values: props.repos.map((repo) => formatLicense(repo)),
    },
    {
      label: t('academicSkills.table.lastPush'),
      values: props.repos.map((repo) => repo.last_push_date || '—'),
    },
    {
      label: t('academicSkills.compare.category'),
      values: props.repos.map((repo) =>
        getLocalizedLabel(repo.category, language)
      ),
    },
    {
      label: t('academicSkills.compare.platforms'),
      values: props.repos.map((repo) => {
        const agents = Array.isArray(repo.agents) ? repo.agents : []
        return agents.length > 0
          ? agents.map(getPlatformLabel).join(' / ')
          : '—'
      }),
    },
    {
      label: t('academicSkills.badges.citationVerified'),
      values: props.repos.map((repo) =>
        repo.verifies_citations === true
          ? t('academicSkills.compare.yes')
          : t('academicSkills.compare.notMarked')
      ),
    },
  ]

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t('academicSkills.compare.dialogTitle')}
      description={t('academicSkills.compare.dialogDescription')}
      contentClassName='sm:max-w-4xl max-h-[85vh]'
    >
      <div className='space-y-6'>
        <section className='space-y-2'>
          <h3 className='text-foreground text-sm font-semibold'>
            {t('academicSkills.compare.growthHeading')}
          </h3>
          <HistoryChart
            repos={props.repos}
            seriesByRepo={props.seriesByRepo}
            relative
          />
        </section>

        <section className='border-border/70 overflow-hidden rounded-lg border'>
          <Table aria-label={t('academicSkills.compare.tableAria')}>
            <TableHeader>
              <TableRow className='bg-muted/40 hover:bg-muted/40'>
                <TableHead className='w-32'>
                  {t('academicSkills.compare.metricColumn')}
                </TableHead>
                {props.repos.map((repo) => (
                  <TableHead
                    key={repo.repo}
                    className='min-w-[140px] font-mono text-xs'
                  >
                    {repo.repo}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.label}>
                  <TableCell className='text-muted-foreground font-medium'>
                    {row.label}
                  </TableCell>
                  {row.values.map((value, index) => (
                    <TableCell
                      key={`${row.label}-${props.repos[index].repo}`}
                      className='font-mono tabular-nums'
                    >
                      {value}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </div>
    </Dialog>
  )
}
