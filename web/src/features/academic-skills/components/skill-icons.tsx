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
import {
  ClaudeCode,
  Cline,
  Cursor,
  Gemini,
  MCP,
  OpenAI,
  OpenCode,
} from '@lobehub/icons'
import {
  BookOpen,
  ClipboardCheck,
  Compass,
  FlaskConical,
  Folder,
  Layers,
  LayoutGrid,
  Microscope,
  PenLine,
  Terminal,
  TestTube2,
} from 'lucide-react'

import { cn } from '@/lib/utils'

interface CategoryIconProps {
  categoryId?: string
  className?: string
}

export function CategoryIcon(props: CategoryIconProps) {
  const iconClassName = cn('size-3.5 shrink-0', props.className)

  switch (props.categoryId) {
    case '':
    case 'all':
    case undefined:
      return <LayoutGrid className={iconClassName} aria-hidden='true' />
    case 'paper-writing':
      return <PenLine className={iconClassName} aria-hidden='true' />
    case 'discipline-specific':
      return <FlaskConical className={iconClassName} aria-hidden='true' />
    case 'general-research':
      return <Compass className={iconClassName} aria-hidden='true' />
    case 'deep-research':
      return <Microscope className={iconClassName} aria-hidden='true' />
    case 'literature-review':
      return <BookOpen className={iconClassName} aria-hidden='true' />
    case 'peer-review':
      return <ClipboardCheck className={iconClassName} aria-hidden='true' />
    case 'experiment-reproducibility':
      return <TestTube2 className={iconClassName} aria-hidden='true' />
    default:
      return <Folder className={iconClassName} aria-hidden='true' />
  }
}

interface PlatformIconProps {
  platform?: string
  size?: number
  className?: string
}

export function PlatformIcon(props: PlatformIconProps) {
  const size = props.size ?? 14
  const iconClassName = cn('shrink-0', props.className)

  switch (props.platform) {
    case '':
    case 'all':
    case undefined:
      return <Layers size={size} className={iconClassName} aria-hidden='true' />
    case 'claude-code':
      return (
        <ClaudeCode.Color
          size={size}
          className={iconClassName}
          aria-hidden='true'
        />
      )
    case 'codex':
      return <OpenAI size={size} className={iconClassName} aria-hidden='true' />
    case 'mcp':
      return <MCP size={size} className={iconClassName} aria-hidden='true' />
    case 'gemini':
      return (
        <Gemini.Color
          size={size}
          className={iconClassName}
          aria-hidden='true'
        />
      )
    case 'cursor':
      return <Cursor size={size} className={iconClassName} aria-hidden='true' />
    case 'cline':
      return <Cline size={size} className={iconClassName} aria-hidden='true' />
    case 'opencode':
      return (
        <OpenCode size={size} className={iconClassName} aria-hidden='true' />
      )
    default:
      return (
        <Terminal size={size} className={iconClassName} aria-hidden='true' />
      )
  }
}
