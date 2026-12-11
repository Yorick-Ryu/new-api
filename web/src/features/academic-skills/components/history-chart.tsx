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
import { formatCompactNumber, formatNumber } from '@/lib/format'

import { CHART_SERIES_COLORS } from '../constants'
import { isoDay } from '../lib/utils'
import type { HistoryPoint, SkillRepo } from '../types'

interface HistoryChartProps {
  repos: SkillRepo[]
  seriesByRepo: Map<string, HistoryPoint[]>
  relative?: boolean
}

interface ChartLine {
  repo: string
  color: string
  points: HistoryPoint[]
}

export function HistoryChart(props: HistoryChartProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  const lines = useMemo<ChartLine[]>(() => {
    return props.repos.map((repo, index) => {
      const rawPoints = props.seriesByRepo.get(repo.repo) ?? []
      const base = rawPoints.length > 0 ? rawPoints[0].y : 0
      return {
        repo: repo.repo,
        color: CHART_SERIES_COLORS[index % CHART_SERIES_COLORS.length],
        points: rawPoints.map((point) => ({
          t: point.t,
          y: props.relative ? point.y - base : point.y,
        })),
      }
    })
  }, [props.relative, props.repos, props.seriesByRepo])

  const allPoints = useMemo(
    () => lines.flatMap((line) => line.points),
    [lines]
  )

  if (allPoints.length === 0) {
    return (
      <div className='bg-muted/30 text-muted-foreground rounded-lg border border-dashed px-4 py-8 text-center text-sm'>
        {t('academicSkills.chart.noHistory')}
      </div>
    )
  }

  const from = Math.min(...allPoints.map((point) => point.t))
  const to = Math.max(...allPoints.map((point) => point.t))
  const min = Math.min(...allPoints.map((point) => point.y))
  const max = Math.max(...allPoints.map((point) => point.y))

  const rawStep = Math.max(1, (max - min) / 3)
  const magnitude = 10 ** Math.floor(Math.log10(rawStep))
  const niceUnit =
    [1, 2, 5, 10].find((unit) => unit * magnitude >= rawStep) ?? 10
  const step = niceUnit * magnitude
  const low = Math.floor(min / step) * step
  const high = Math.max(low + step, Math.ceil(max / step) * step)

  const width = props.relative ? 640 : 480
  const height = 190
  const left = 54
  const right = width - 16
  const top = 14
  const bottom = 158

  const xPos = (timestamp: number) => {
    if (from === to) return (left + right) / 2
    return left + ((right - left) * (timestamp - from)) / (to - from)
  }

  const yPos = (value: number) => {
    return bottom - ((bottom - top) * (value - low)) / (high - low)
  }

  const ticks: number[] = []
  for (let tick = low; tick <= high + step * 0.001; tick += step) {
    ticks.push(Math.round(tick))
  }

  const metricLabel = props.relative
    ? t('academicSkills.chart.relativeMetric')
    : t('academicSkills.chart.starsHistory')

  return (
    <figure className='space-y-3'>
      <div className='bg-muted/20 border-border/60 rounded-lg border p-3'>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role='img'
          aria-label={t('academicSkills.chart.ariaLabel', {
            metric: metricLabel,
            from: isoDay(from),
            to: isoDay(to),
            min: formatNumber(min, locale),
            max: formatNumber(max, locale),
          })}
          className='h-auto w-full overflow-visible'
        >
          {ticks.map((tick) => {
            const y = yPos(tick)
            return (
              <g key={tick}>
                <line
                  x1={left}
                  x2={right}
                  y1={y}
                  y2={y}
                  className='stroke-border'
                  strokeDasharray='3 3'
                  strokeWidth={1}
                />
                <text
                  x={left - 8}
                  y={y + 3.5}
                  textAnchor='end'
                  className='fill-muted-foreground text-[10px] tabular-nums'
                >
                  {formatCompactNumber(tick, locale)}
                </text>
              </g>
            )
          })}

          <path
            d={`M${left} ${top}V${bottom}H${right}`}
            fill='none'
            className='stroke-border'
            strokeWidth={1}
          />

          {from === to ? (
            <text
              x={xPos(from)}
              y={bottom + 18}
              textAnchor='middle'
              className='fill-muted-foreground text-[10px] tabular-nums'
            >
              {isoDay(from)}
            </text>
          ) : (
            <>
              <text
                x={left}
                y={bottom + 18}
                textAnchor='start'
                className='fill-muted-foreground text-[10px] tabular-nums'
              >
                {isoDay(from)}
              </text>
              <text
                x={right}
                y={bottom + 18}
                textAnchor='end'
                className='fill-muted-foreground text-[10px] tabular-nums'
              >
                {isoDay(to)}
              </text>
            </>
          )}

          {lines.map((line) => {
            if (line.points.length === 0) return null
            const coords = line.points.map(
              (point) => [xPos(point.t), yPos(point.y)] as const
            )
            const pointsAttr = coords.map(([x, y]) => `${x},${y}`).join(' ')
            const last = coords.at(-1)
            if (!last) return null
            return (
              <g key={line.repo}>
                <polyline
                  points={pointsAttr}
                  fill='none'
                  stroke={line.color}
                  strokeWidth={2.2}
                  strokeLinecap='round'
                  strokeLinejoin='round'
                />
                <circle cx={last[0]} cy={last[1]} r={3} fill={line.color} />
              </g>
            )
          })}
        </svg>
      </div>

      <figcaption className='flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs'>
        {lines.map((line) => (
          <span
            key={line.repo}
            className='text-muted-foreground inline-flex items-center gap-1.5'
          >
            <span
              className='inline-block size-2.5 shrink-0 rounded-full'
              style={{ backgroundColor: line.color }}
              aria-hidden='true'
            />
            <span className='font-mono text-[11px]'>{line.repo}</span>
            {line.points.length === 0 && (
              <span>({t('academicSkills.common.noRecord')})</span>
            )}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
