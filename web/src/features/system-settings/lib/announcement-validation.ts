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
import * as z from 'zod'

import { isPopupLink } from '@/lib/announcement-popup'

export function parseAnnouncementRecipients(input: string): number[] | null {
  const parts = input.split(/[\s,，;；]+/u).filter(Boolean)
  if (
    parts.length === 0 ||
    parts.some(
      (id) => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))
    )
  ) {
    return null
  }
  return [...new Set(parts.map(Number))]
}

export const announcementSchema = z
  .object({
    popupTitle: z
      .string()
      .trim()
      .refine((value) => [...value].length <= 80, {
        message: 'Popup titles must be at most 80 characters.',
      }),
    // Match the backend's Unicode code point count, including non-BMP characters.
    content: z
      .string()
      .refine((value) => value.trim().length > 0, {
        message: 'Content is required',
      })
      .refine((value) => [...value].length <= 500, {
        message: 'Content must be at most 500 characters',
      }),
    publishDate: z.string().min(1, 'Publish date is required'),
    type: z.enum(['default', 'ongoing', 'success', 'warning', 'error']),
    popup: z.boolean(),
    audience: z.enum(['all', 'selected']),
    recipients: z.string(),
    popupAction: z.enum(['close', 'details', 'link']),
    primaryLabel: z.string().trim(),
    cancelLabel: z.string().trim(),
    confirmLabel: z.string().trim(),
    detailsTitle: z.string().trim(),
    detailsContent: z.string().trim(),
    linkUrl: z.string().trim(),
    extra: z
      .string()
      .refine((value) => [...value].length <= 200, {
        message: 'Extra must be at most 200 characters',
      })
      .optional(),
  })
  .superRefine((values, ctx) => {
    if (!values.popup && values.audience === 'all') return
    const error = (key: keyof typeof values, message: string) =>
      ctx.addIssue({ code: 'custom', path: [key], message })
    for (const name of [
      'primaryLabel',
      'cancelLabel',
      'confirmLabel',
    ] as const) {
      if (name === 'confirmLabel' && values.popupAction !== 'details') continue
      if ([...values[name]].length > 40) {
        error(name, 'Button labels must be at most 40 characters.')
      }
    }
    if (values.popupAction === 'details') {
      if ([...values.detailsTitle].length > 80) {
        error('detailsTitle', 'Popup titles must be at most 80 characters.')
      }
      if (!values.detailsContent || [...values.detailsContent].length > 500) {
        error(
          'detailsContent',
          'Enter 1 to 500 characters for the second popup.'
        )
      }
    }
    if (values.popupAction === 'link' && !isPopupLink(values.linkUrl)) {
      error('linkUrl', 'Enter an HTTP(S) URL or a site path starting with /.')
    }
  })
  .refine(
    (values) =>
      values.audience === 'all' ||
      parseAnnouncementRecipients(values.recipients) !== null,
    {
      path: ['recipients'],
      message: 'Enter one or more valid user IDs.',
    }
  )

export type AnnouncementFormValues = z.infer<typeof announcementSchema>
