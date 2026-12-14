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
import type { TFunction } from 'i18next'

import type { AnnouncementItem } from '@/features/dashboard/types'

import { isHttpUrl } from './content-format'

export function isPopupLink(value: string) {
  if (/[\s\\\p{Cc}]/u.test(value)) return false
  if (value.startsWith('/')) return !value.startsWith('//')
  if (!/^https?:\/\/[^/]/iu.test(value) || !isHttpUrl(value)) return false
  const url = new URL(value)
  return !url.username && !url.password
}

// Only older, activity-specific notices need their original copy restored.
export function popupFields(item: Partial<AnnouncementItem>, t: TFunction) {
  const legacy = !item.popupAction && item.applicationContent?.trim()
  return {
    popupTitle:
      item.popupTitle?.trim() || (legacy ? t('Research group invitation') : ''),
    popupAction:
      item.popupAction ?? (legacy ? ('details' as const) : ('close' as const)),
    primaryLabel:
      item.primaryLabel?.trim() ||
      (legacy ? t('Apply for my research group') : ''),
    cancelLabel: item.cancelLabel?.trim() ?? '',
    linkUrl: item.linkUrl?.trim() ?? '',
    detailsTitle:
      item.detailsTitle?.trim() ||
      (legacy ? t('Apply for my research group') : ''),
    detailsContent: legacy || item.detailsContent?.trim() || '',
    confirmLabel: item.confirmLabel?.trim() ?? '',
  }
}

export function primaryPlaceholder(
  action: AnnouncementItem['popupAction'],
  t: TFunction
) {
  if (action === 'link') return t('Open link')
  if (action === 'details') return t('View details')
  return t('I understand')
}
