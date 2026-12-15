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
import { lazy, Suspense } from 'react'

import { HtmlContent, type HtmlContentVariant } from '@/components/html-content'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

// Keep announcements readable even if an async asset is unavailable.
function PlainText({
  children,
  className,
}: {
  children: string
  className?: string
}) {
  return (
    <div className={cn('whitespace-pre-wrap wrap-anywhere', className)}>
      {children}
    </div>
  )
}

const Markdown = lazy(async () => {
  try {
    const renderer = await import('@/components/ui/markdown')
    return { default: renderer.Markdown }
  } catch {
    return { default: PlainText }
  }
})

type RichContentMode = 'markdown' | 'html'

interface RichContentProps {
  content: string
  mode?: RichContentMode
  breaks?: boolean
  className?: string
  htmlVariant?: HtmlContentVariant
}

export function RichContent(props: RichContentProps) {
  if (props.mode === 'html') {
    return (
      <HtmlContent
        content={props.content}
        className={props.className}
        variant={props.htmlVariant}
      />
    )
  }

  if (!props.content) return null

  return (
    <Suspense fallback={<Skeleton aria-busy='true' className='h-5 w-full' />}>
      <Markdown breaks={props.breaks} className={props.className}>
        {props.content}
      </Markdown>
    </Suspense>
  )
}
