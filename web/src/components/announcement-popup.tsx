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
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { RichContent } from '@/components/rich-content'
import { Button, buttonVariants } from '@/components/ui/button'
import type { AnnouncementItem } from '@/features/dashboard/types'
import { useStatus } from '@/hooks/use-status'
import {
  isPopupLink,
  popupFields,
  primaryPlaceholder,
} from '@/lib/announcement-popup'
import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'
import { formatDateTimeObject } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

type AnnouncementPopupProps = {
  announcement: AnnouncementItem
  onAcknowledge: () => void
  onPrimaryClick?: () => void
}

const buttonClass =
  'h-auto min-h-8 min-w-0 whitespace-normal [overflow-wrap:anywhere]'

export function AnnouncementPopup({
  announcement,
  onAcknowledge,
  onPrimaryClick,
}: AnnouncementPopupProps) {
  const { t } = useTranslation()
  const [showDetails, setShowDetails] = useState(false)
  const fields = popupFields(announcement, t)
  const action = fields.popupAction
  const cancel = fields.cancelLabel || (action === 'close' ? '' : t('Not now'))
  const primary = fields.primaryLabel || primaryPlaceholder(action, t)
  const details = fields.detailsContent
  const handlePrimaryClick = () => {
    onPrimaryClick?.()
    if (action === 'details' && details) setShowDetails(true)
    else onAcknowledge()
  }
  const markdown = /^https?:\/\/[^\s<>]+$/iu.test(details)
    ? `![${t('QR code')}](<${details}>)`
    : details
  return (
    <Dialog
      key={showDetails ? 'details' : 'main'}
      open
      onOpenChange={(open) => {
        if (!open) onAcknowledge()
      }}
      title={
        showDetails
          ? fields.detailsTitle || t('Details')
          : fields.popupTitle || t('Important announcement')
      }
      titleClassName='[overflow-wrap:anywhere]'
      description={
        !showDetails && announcement.publishDate
          ? `${t('Published:')} ${formatDateTimeObject(new Date(announcement.publishDate))}`
          : undefined
      }
      contentClassName='sm:max-w-xl'
      bodyClassName='space-y-4 break-words [&_img]:mx-auto [&_img]:h-auto [&_img]:max-w-full'
      footerClassName='sm:flex-wrap'
      footer={
        showDetails ? (
          <Button className={buttonClass} onClick={onAcknowledge}>
            {fields.confirmLabel || t('I understand')}
          </Button>
        ) : (
          <>
            {cancel && (
              <Button
                className={buttonClass}
                variant='outline'
                onClick={onAcknowledge}
              >
                {cancel}
              </Button>
            )}
            {action === 'link' && isPopupLink(fields.linkUrl) ? (
              <a
                className={cn(buttonVariants(), buttonClass)}
                href={fields.linkUrl}
                target='_blank'
                rel='noopener noreferrer'
                onClick={handlePrimaryClick}
              >
                {primary}
              </a>
            ) : (
              <Button className={buttonClass} onClick={handlePrimaryClick}>
                {primary}
              </Button>
            )}
          </>
        )
      }
    >
      <RichContent
        breaks
        content={showDetails ? markdown : announcement.content}
      />
      {!showDetails && announcement.extra && (
        <RichContent
          breaks
          content={announcement.extra}
          className='text-muted-foreground border-t pt-4'
        />
      )}
    </Dialog>
  )
}

function TargetedReminder() {
  const { mutate: recordClick } = useMutation({
    mutationFn: async (id: number) => {
      const response = await api.post<{ success: boolean }>(
        `/api/user/self/announcement-popup/${id}/click`
      )
      requireServerSuccess(response.data)
    },
    retry: false,
    gcTime: 0,
    meta: { errorToast: false },
  })
  const { mutate, data, reset, isIdle } = useMutation({
    mutationFn: async () => {
      const response = await api.post<{
        success: boolean
        data: AnnouncementItem | null
      }>('/api/user/self/announcement-popup')
      return requireServerSuccess(response.data).data
    },
    retry: false,
    gcTime: 0,
    meta: { errorToast: false },
  })

  useEffect(() => {
    if (!isIdle) return
    // Claim only when the tab can display the popup. Wait for other dialogs
    // (including a closing public announcement) to release their focus trap.
    const observer = new MutationObserver(tryClaim)
    function stop() {
      observer.disconnect()
      document.removeEventListener('visibilitychange', tryClaim)
    }
    function tryClaim() {
      if (
        document.hidden ||
        document.querySelector('[role="dialog"],[role="alertdialog"]')
      ) {
        return
      }
      stop()
      mutate()
    }
    const timer = window.setTimeout(() => {
      observer.observe(document.body, { childList: true, subtree: true })
      document.addEventListener('visibilitychange', tryClaim)
      tryClaim()
    }, 0)
    return () => {
      window.clearTimeout(timer)
      stop()
    }
  }, [isIdle, mutate])

  if (!data) return null
  return (
    <AnnouncementPopup
      key={data.id}
      announcement={data}
      onAcknowledge={reset}
      onPrimaryClick={() => {
        if (data.id) recordClick(data.id)
      }}
    />
  )
}

function UserAnnouncementReminder(props: {
  hasTargeted: boolean
  userId: number
  announcements: AnnouncementItem[]
}) {
  const storageKey = `announcement-popup-read:${props.userId}`
  const [acknowledged, setAcknowledged] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(
        localStorage.getItem(storageKey) || '[]'
      )
      return Array.isArray(saved) &&
        saved.every((item) => typeof item === 'string')
        ? saved
        : []
    } catch {
      return []
    }
  })
  const pending = props.announcements
    .filter((item) => {
      if (item?.popup !== true || !item.content?.trim()) return false
      const publishedAt = Date.parse(item.publishDate || '')
      return Number.isFinite(publishedAt) && publishedAt <= Date.now()
    })
    .sort(
      (a, b) =>
        Date.parse(b.publishDate || '') - Date.parse(a.publishDate || '')
    )
    .map((announcement) => ({
      announcement,
      revision: JSON.stringify([
        announcement.id,
        announcement.publishDate,
        announcement.content,
        announcement.extra || '',
      ]),
    }))
    .find((item) => !acknowledged.includes(item.revision))

  if (!pending) return props.hasTargeted ? <TargetedReminder /> : null

  const acknowledge = () => {
    const next = [...acknowledged, pending.revision]
    setAcknowledged(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // Still dismiss for this visit when browser storage is unavailable.
    }
  }

  return (
    <AnnouncementPopup
      key={pending.revision}
      announcement={pending.announcement}
      onAcknowledge={acknowledge}
    />
  )
}

export function AnnouncementReminder() {
  const userId = useAuthStore((state) => state.auth.user?.id)
  const { status, loading, error, isPlaceholderData } = useStatus()
  if (
    !userId ||
    loading ||
    error ||
    isPlaceholderData ||
    !status?.announcements_enabled
  ) {
    return null
  }
  return (
    <UserAnnouncementReminder
      key={userId}
      hasTargeted={status.has_targeted_popups === true}
      userId={userId}
      announcements={
        Array.isArray(status.announcements)
          ? (status.announcements as AnnouncementItem[])
          : []
      }
    />
  )
}
