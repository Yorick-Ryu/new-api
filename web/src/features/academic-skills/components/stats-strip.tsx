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
import { Clock, Layers, Sparkles, Star, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { formatLocalDay } from '../lib/utils'

interface StatsStripProps {
  totalRepos: number
  totalStars: number
  snapshotTime: number
  featuredCount: number | null
}

interface StatItem {
  key: string
  label: string
  value: string
  description: string
  icon: LucideIcon
  iconTone: IconBadgeTone
}

export function StatsStrip(props: StatsStripProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  const items: StatItem[] = [
    {
      key: 'repos',
      label: t('academicSkills.stats.repos'),
      value: formatNumber(props.totalRepos, locale),
      description: t('academicSkills.stats.reposDesc'),
      icon: Layers,
      iconTone: 'info',
    },
    {
      key: 'stars',
      label: t('academicSkills.stats.totalStars'),
      value: formatNumber(props.totalStars, locale),
      description: t('academicSkills.stats.totalStarsDesc'),
      icon: Star,
      iconTone: 'warning',
    },
    {
      key: 'updated',
      label: t('academicSkills.stats.lastUpdated'),
      value: formatLocalDay(props.snapshotTime),
      description: t('academicSkills.stats.lastUpdatedDesc'),
      icon: Clock,
      iconTone: 'chart-3',
    },
    {
      key: 'featured',
      label: t('academicSkills.stats.featured'),
      value:
        props.featuredCount != null
          ? formatNumber(props.featuredCount, locale)
          : '—',
      description: t('academicSkills.stats.featuredDesc'),
      icon: Sparkles,
      iconTone: 'success',
    },
  ]

  return (
    <section
      aria-label={t('academicSkills.stats.ariaLabel')}
      className='bg-card overflow-hidden rounded-lg border'
    >
      <div className='divide-border/60 grid min-w-0 grid-cols-2 divide-x divide-y lg:grid-cols-4 lg:divide-y-0'>
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.key}
              role='group'
              aria-label={item.label}
              className='min-w-0 px-3 py-3 sm:px-4 sm:py-4'
            >
              <div className='flex min-w-0 items-center gap-1.5 sm:gap-2'>
                <IconBadge
                  tone={item.iconTone}
                  size='stat'
                  className='size-4 rounded-sm sm:size-7 sm:rounded-md [&>svg]:size-2.5 sm:[&>svg]:size-3.5'
                >
                  <Icon />
                </IconBadge>
                <span className='text-muted-foreground truncate text-[11px] leading-4 font-medium tracking-wide uppercase sm:text-xs sm:tracking-wider'>
                  {item.label}
                </span>
              </div>

              <div
                className='text-foreground mt-1 max-w-full truncate font-mono text-base leading-tight font-bold tracking-tight tabular-nums sm:mt-2 sm:text-2xl sm:leading-normal'
                title={item.value}
              >
                {item.value}
              </div>

              <div className='text-muted-foreground/60 mt-1 hidden text-xs md:block'>
                {item.description}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
