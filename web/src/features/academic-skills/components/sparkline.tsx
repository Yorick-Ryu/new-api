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
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { MS_PER_DAY } from '../constants'
import type { HistoryPoint } from '../types'

interface SparklineProps {
  points?: HistoryPoint[]
  snapshotDay: number
  className?: string
}

export function Sparkline(props: SparklineProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  const recentPoints = useMemo(() => {
    if (!props.points || !Number.isFinite(props.snapshotDay)) return []
    const windowStart = props.snapshotDay - MS_PER_DAY * 6
    return props.points.filter(
      (point) => point.t <= props.snapshotDay && point.t >= windowStart
    )
  }, [props.points, props.snapshotDay])

  if (recentPoints.length === 0) {
    return (
      <span className='text-muted-foreground text-xs'>
        {t('academicSkills.common.noRecord')}
      </span>
    )
  }

  const values = recentPoints.map((point) => point.y)
  const min = Math.min(...values)
  const max = Math.max(...values)

  const coords = recentPoints.map((point) => {
    const x =
      3 + (82 * ((point.t - props.snapshotDay) / MS_PER_DAY + 6)) / 6
    const y = max === min ? 13 : 23 - (20 * (point.y - min)) / (max - min)
    return [x, y] as const
  })

  const polylinePoints = coords.map(([x, y]) => `${x},${y}`).join(' ')
  const lastCoord = coords.at(-1)
  const firstPoint = recentPoints.at(0)
  const latestPoint = recentPoints.at(-1)
  if (!lastCoord || !firstPoint || !latestPoint) {
    return null
  }
  const firstValue = firstPoint.y
  const latestValue = latestPoint.y

  let strokeClass = 'text-muted-foreground'
  if (latestValue > firstValue) {
    strokeClass = 'text-primary'
  } else if (latestValue < firstValue) {
    strokeClass = 'text-destructive'
  }

  return (
    <svg
      viewBox='0 0 88 26'
      role='img'
      aria-label={t('academicSkills.sparkline.ariaLabel', {
        first: formatNumber(firstValue, locale),
        latest: formatNumber(latestValue, locale),
      })}
      className={cn('h-6 w-[88px] shrink-0 overflow-visible', strokeClass, props.className)}
    >
      <polyline
        points={polylinePoints}
        fill='none'
        stroke='currentColor'
        strokeWidth={1.75}
        strokeLinecap='round'
        strokeLinejoin='round'
      />
      <circle cx={lastCoord[0]} cy={lastCoord[1]} r={2.2} fill='currentColor' />
    </svg>
  )
}
