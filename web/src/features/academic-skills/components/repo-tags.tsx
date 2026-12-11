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
import { CheckCircle2, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'

import { getLocalizedLabel, getPlatformLabel } from '../lib/utils'
import type { FeaturedPick, SkillRepo } from '../types'
import { CategoryIcon, PlatformIcon } from './skill-icons'

interface RepoTagsProps {
  repo: SkillRepo
  featuredPick?: FeaturedPick
  detailMode?: boolean
}

export function RepoTags(props: RepoTagsProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage || i18n.language
  const agents = Array.isArray(props.repo.agents) ? props.repo.agents : []

  return (
    <div className='flex flex-wrap items-center gap-1.5'>
      {props.featuredPick && (
        <Badge
          variant='default'
          className='bg-primary/15 text-primary border-primary/25 gap-1 border font-medium'
        >
          <Sparkles className='size-3' aria-hidden='true' />
          <span>
            {props.featuredPick.badge ||
              t('academicSkills.badges.featuredDefault')}
          </span>
        </Badge>
      )}

      {props.repo.category && (
        <Badge variant='secondary' className='gap-1 font-normal'>
          <CategoryIcon categoryId={props.repo.category.id} className='size-3' />
          <span>{getLocalizedLabel(props.repo.category, language)}</span>
        </Badge>
      )}

      {props.detailMode && props.repo.trend && (
        <Badge variant='outline' className='font-normal'>
          {getLocalizedLabel(props.repo.trend, language)}
        </Badge>
      )}

      {!props.detailMode &&
        agents.map((agent) => (
          <Badge key={agent} variant='outline' className='gap-1 font-normal'>
            <PlatformIcon platform={agent} size={12} />
            <span>{getPlatformLabel(agent)}</span>
          </Badge>
        ))}

      {props.repo.verifies_citations === true && (
        <Badge
          variant='outline'
          className='border-success/30 bg-success/10 text-success gap-1 font-normal'
        >
          <CheckCircle2 className='size-3' aria-hidden='true' />
          <span>{t('academicSkills.badges.citationVerified')}</span>
        </Badge>
      )}
    </div>
  )
}
