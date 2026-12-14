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
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2, Save } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { AnnouncementPopup } from '@/components/announcement-popup'
import { StaticDataTable } from '@/components/data-table/static/static-data-table'
import { StaticRowActions } from '@/components/data-table/static/static-row-actions'
import { DateTimePicker } from '@/components/datetime-picker'
import { Dialog } from '@/components/dialog'
import { StatusBadge } from '@/components/status-badge'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { AnnouncementItem } from '@/features/dashboard/types'
import { toIntlLocale } from '@/i18n/languages'
import { popupFields } from '@/lib/announcement-popup'
import dayjs from '@/lib/dayjs'
import { formatNumber, formatTimestampRelative } from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'

import { SettingsSwitchField } from '../components/settings-form-layout'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'
import {
  announcementSchema,
  parseAnnouncementRecipients,
  type AnnouncementFormValues,
} from '../lib/announcement-validation'
import { AnnouncementPopupFields } from './announcement-popup-fields'

type Announcement = AnnouncementItem & {
  id: number
  publishDate: string
  type: NonNullable<AnnouncementItem['type']>
  audience?: 'selected' | 'all'
  targetUserIds?: number[]
}

type AnnouncementsSectionProps = {
  enabled: boolean
  data: string
}

const ANNOUNCEMENT_FORM_ID = 'announcement-form'

const typeOptions = [
  {
    value: 'default',
    label: 'Default',
    color: 'bg-gray-500',
    badgeVariant: 'neutral' as const,
  },
  {
    value: 'ongoing',
    label: 'Ongoing',
    color: 'bg-blue-500',
    badgeVariant: 'info' as const,
  },
  {
    value: 'success',
    label: 'Success',
    color: 'bg-green-500',
    badgeVariant: 'success' as const,
  },
  {
    value: 'warning',
    label: 'Warning',
    color: 'bg-orange-500',
    badgeVariant: 'warning' as const,
  },
  {
    value: 'error',
    label: 'Error',
    color: 'bg-red-500',
    badgeVariant: 'danger' as const,
  },
]

export function AnnouncementsSection({
  enabled,
  data,
}: AnnouncementsSectionProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const updateOption = useUpdateOption()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [isEnabled, setIsEnabled] = useState(enabled)
  const [hasChanges, setHasChanges] = useState(false)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [showDialog, setShowDialog] = useState(false)
  const [previewAnnouncement, setPreviewAnnouncement] =
    useState<AnnouncementFormValues | null>(null)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [editingAnnouncement, setEditingAnnouncement] =
    useState<Announcement | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<'single' | 'batch'>('single')

  const form = useForm<AnnouncementFormValues>({
    resolver: zodResolver(announcementSchema),
    defaultValues: {
      ...popupFields({}, t),
      content: '',
      publishDate: new Date().toISOString(),
      type: 'default',
      extra: '',
      popup: false,
      audience: 'all',
      recipients: '',
    },
  })

  const targeted = form.watch('audience') === 'selected'
  const popupEnabled = form.watch('popup') || targeted
  const recipients = parseAnnouncementRecipients(form.watch('recipients'))

  useEffect(() => {
    try {
      const parsed = JSON.parse(data || '[]')
      if (Array.isArray(parsed)) {
        setAnnouncements(
          parsed.map((item, idx) => ({
            ...item,
            id: item.id || idx + 1,
          }))
        )
      }
    } catch {
      setAnnouncements([])
    }
  }, [data])

  useEffect(() => {
    setIsEnabled(enabled)
  }, [enabled])

  const handleToggleEnabled = async (checked: boolean) => {
    try {
      await updateOption.mutateAsync({
        key: 'console_setting.announcements_enabled',
        value: checked,
      })
      setIsEnabled(checked)
      toast.success(t('Setting saved'))
    } catch (error) {
      handleServerError(error, t('Failed to update setting'))
    }
  }

  const handleAdd = () => {
    setEditingAnnouncement(null)
    form.reset({
      ...popupFields({}, t),
      content: '',
      publishDate: new Date().toISOString(),
      type: 'default',
      extra: '',
      popup: false,
      audience: 'all',
      recipients: '',
    })
    setShowDialog(true)
  }

  const handleEdit = (announcement: Announcement) => {
    setEditingAnnouncement(announcement)
    form.reset({
      ...popupFields(announcement, t),
      content: announcement.content,
      publishDate: announcement.publishDate,
      type: announcement.type,
      extra: announcement.extra || '',
      popup: announcement.popup === true,
      audience: announcement.audience ?? 'all',
      recipients: announcement.targetUserIds?.join(', ') ?? '',
    })
    setShowDialog(true)
  }

  const handleDelete = (announcement: Announcement) => {
    setEditingAnnouncement(announcement)
    setDeleteTarget('single')
    setShowDeleteDialog(true)
  }

  const handleBatchDelete = () => {
    if (selectedIds.length === 0) {
      toast.error(t('Please select items to delete'))
      return
    }
    setDeleteTarget('batch')
    setShowDeleteDialog(true)
  }

  const confirmDelete = () => {
    if (deleteTarget === 'single' && editingAnnouncement) {
      setAnnouncements((prev) =>
        prev.filter((item) => item.id !== editingAnnouncement.id)
      )
      setHasChanges(true)
      toast.success(t('Announcement deleted. Click "Save Settings" to apply.'))
    } else if (deleteTarget === 'batch') {
      setAnnouncements((prev) =>
        prev.filter((item) => !selectedIds.includes(item.id))
      )
      setSelectedIds([])
      setHasChanges(true)
      toast.success(
        t('{{count}} announcements deleted. Click "Save Settings" to apply.', {
          count: selectedIds.length,
        })
      )
    }
    setShowDeleteDialog(false)
    setEditingAnnouncement(null)
  }

  const handleSubmitForm = (values: AnnouncementFormValues) => {
    const {
      audience,
      recipients,
      popupTitle,
      content,
      type,
      extra,
      publishDate,
      popupAction,
    } = values
    const announcement: Announcement = {
      id:
        editingAnnouncement?.id ??
        Math.max(Date.now(), ...announcements.map((item) => item.id + 1)),
      content,
      type,
      extra,
      publishDate,
      popup: values.popup || audience === 'selected',
    }
    if (popupTitle) announcement.popupTitle = popupTitle
    if (audience === 'selected') {
      const ids = parseAnnouncementRecipients(recipients)
      if (!ids) return
      announcement.audience = audience
      announcement.targetUserIds = ids
    }
    if (announcement.popup) {
      announcement.popupAction = popupAction
      if (values.primaryLabel) announcement.primaryLabel = values.primaryLabel
      if (values.cancelLabel) announcement.cancelLabel = values.cancelLabel
      if (popupAction === 'details') {
        announcement.detailsContent = values.detailsContent
        if (values.detailsTitle) announcement.detailsTitle = values.detailsTitle
        if (values.confirmLabel) announcement.confirmLabel = values.confirmLabel
      } else if (popupAction === 'link') {
        announcement.linkUrl = values.linkUrl
      }
    }
    if (editingAnnouncement) {
      setAnnouncements((prev) =>
        prev.map((item) =>
          item.id === editingAnnouncement.id ? announcement : item
        )
      )
      toast.success(t('Announcement updated. Click "Save Settings" to apply.'))
    } else {
      setAnnouncements((prev) => [...prev, announcement])
      toast.success(t('Announcement added. Click "Save Settings" to apply.'))
    }
    setHasChanges(true)
    setShowDialog(false)
  }

  const handleSaveAll = async () => {
    try {
      await updateOption.mutateAsync({
        key: 'console_setting.announcements',
        value: JSON.stringify(announcements),
      })
      setHasChanges(false)
      toast.success(t('Announcements saved successfully'))
    } catch (error) {
      handleServerError(error, t('Failed to save announcements'))
    }
  }

  const toggleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? announcements.map((item) => item.id) : [])
  }

  const toggleSelectOne = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? [...prev, id] : prev.filter((item) => item !== id)
    )
  }

  const sortedAnnouncements = useMemo(() => {
    return [...announcements].sort((a, b) => {
      return (
        new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime()
      )
    })
  }, [announcements])

  return (
    <SettingsSection title={t('Announcements')}>
      <div className='space-y-4'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex flex-wrap items-center gap-2'>
            <Button onClick={handleAdd} size='sm'>
              <Plus className='mr-2 h-4 w-4' />
              {t('Add Announcement')}
            </Button>
            <Button
              onClick={handleBatchDelete}
              size='sm'
              variant='destructive'
              disabled={selectedIds.length === 0}
            >
              <Trash2 className='mr-2 h-4 w-4' />
              {t('Delete (')}
              {selectedIds.length})
            </Button>
            <Button
              onClick={handleSaveAll}
              size='sm'
              variant='secondary'
              disabled={!hasChanges || updateOption.isPending}
            >
              <Save className='mr-2 h-4 w-4' />
              {updateOption.isPending ? t('Saving...') : t('Save Settings')}
            </Button>
          </div>
          <SettingsSwitchField
            checked={isEnabled}
            onCheckedChange={handleToggleEnabled}
            label={t('Enabled')}
            className='py-0'
          />
        </div>

        <StaticDataTable
          data={sortedAnnouncements}
          getRowKey={(announcement) => announcement.id}
          emptyContent={t(
            'No announcements yet. Click "Add Announcement" to create one.'
          )}
          columns={[
            {
              id: 'select',
              header: (
                <Checkbox
                  checked={
                    selectedIds.length === announcements.length &&
                    announcements.length > 0
                  }
                  onCheckedChange={toggleSelectAll}
                />
              ),
              className: 'w-12',
              cell: (announcement) => (
                <Checkbox
                  checked={selectedIds.includes(announcement.id)}
                  onCheckedChange={(checked) =>
                    toggleSelectOne(announcement.id, checked as boolean)
                  }
                />
              ),
            },
            {
              id: 'content',
              header: t('Content'),
              cellClassName: 'max-w-xs truncate',
              cell: (announcement) => (
                <>
                  {announcement.popupTitle && (
                    <div className='truncate font-medium'>
                      {announcement.popupTitle}
                    </div>
                  )}
                  <div className='truncate'>{announcement.content}</div>
                </>
              ),
            },
            {
              id: 'publish-date',
              header: t('Publish Date'),
              cell: (announcement) => (
                <div className='flex flex-col gap-1'>
                  <span className='text-sm font-medium'>
                    {formatTimestampRelative(
                      new Date(announcement.publishDate).getTime(),
                      'milliseconds',
                      locale
                    )}
                  </span>
                  <span className='text-muted-foreground text-xs'>
                    {dayjs(announcement.publishDate).format(
                      'YYYY-MM-DD HH:mm:ss'
                    )}
                  </span>
                </div>
              ),
            },
            {
              id: 'type',
              header: t('Type'),
              cell: (announcement) => (
                <StatusBadge
                  label={
                    typeOptions.find((opt) => opt.value === announcement.type)
                      ?.label
                  }
                  variant={
                    typeOptions.find((opt) => opt.value === announcement.type)
                      ?.badgeVariant ?? 'neutral'
                  }
                  copyable={false}
                />
              ),
            },
            {
              id: 'extra',
              header: t('Extra'),
              cellClassName: 'text-muted-foreground max-w-xs truncate',
              cell: (announcement) => announcement.extra || '-',
            },
            {
              id: 'audience',
              header: t('Audience'),
              cell: (announcement) =>
                announcement.audience === 'selected' ? (
                  <StatusBadge
                    variant='info'
                    copyable={false}
                    label={t('Selected users ({{total}})', {
                      total: formatNumber(
                        announcement.targetUserIds?.length,
                        locale
                      ),
                    })}
                  />
                ) : (
                  t('All users')
                ),
            },
            {
              id: 'popup',
              header: t('Show as popup'),
              cell: (announcement) => (announcement.popup ? t('Enabled') : '-'),
            },
            {
              id: 'actions',
              header: t('Actions'),
              cell: (announcement) => (
                <StaticRowActions
                  editLabel={t('Edit')}
                  deleteLabel={t('Delete')}
                  menuLabel={t('Open menu')}
                  onEdit={() => handleEdit(announcement)}
                  onDelete={() => handleDelete(announcement)}
                />
              ),
            },
          ]}
        />
      </div>

      <Dialog
        open={showDialog}
        onOpenChange={setShowDialog}
        title={
          editingAnnouncement ? t('Edit Announcement') : t('Add Announcement')
        }
        description={t(
          'Create or update system announcements for the dashboard'
        )}
        contentClassName='max-w-2xl'
        contentHeight='auto'
        bodyClassName='space-y-4'
        footer={
          <>
            <Button
              type='button'
              variant='outline'
              onClick={() => setShowDialog(false)}
            >
              {t('Cancel')}
            </Button>
            <Button type='submit' form={ANNOUNCEMENT_FORM_ID}>
              {editingAnnouncement ? t('Update') : t('Add')}
            </Button>
          </>
        }
      >
        <Form {...form}>
          <form
            id={ANNOUNCEMENT_FORM_ID}
            onSubmit={form.handleSubmit(handleSubmitForm)}
            className='space-y-4'
          >
            <FormField
              control={form.control}
              name='popupTitle'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Popup title (optional)')}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder={t('Important announcement')}
                    />
                  </FormControl>
                  <FormDescription className='flex justify-between gap-2'>
                    <span>{t('Leave blank to use the default title.')}</span>
                    <span className='tabular-nums'>
                      {[...field.value.trim()].length} / 80
                    </span>
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='content'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Content')}</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder={t(
                        'Enter announcement content (supports Markdown/HTML)'
                      )}
                      rows={4}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription className='flex flex-wrap justify-between gap-x-2'>
                    <span>
                      {t('Maximum 500 characters. Supports Markdown and HTML.')}
                    </span>
                    <span className='tabular-nums'>
                      {[...field.value].length} / 500
                    </span>
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='audience'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Audience')}</FormLabel>
                  <FormControl>
                    <RadioGroup
                      className='flex flex-wrap gap-5'
                      value={field.value}
                      onValueChange={(value) => {
                        field.onChange(value)
                        if (value === 'all') {
                          // Avoid carrying a private follow-up into a public popup.
                          form.setValue('popupAction', 'close')
                          form.setValue('detailsTitle', '')
                          form.setValue('detailsContent', '')
                          form.setValue('confirmLabel', '')
                          form.setValue('primaryLabel', '')
                          form.setValue('cancelLabel', '')
                          form.setValue('linkUrl', '')
                          form.setValue('popup', false)
                        }
                      }}
                    >
                      <Label htmlFor='announcement-all'>
                        <RadioGroupItem id='announcement-all' value='all' />
                        {t('All users')}
                      </Label>
                      <Label htmlFor='announcement-selected'>
                        <RadioGroupItem
                          id='announcement-selected'
                          value='selected'
                        />
                        {t('Specific users')}
                      </Label>
                    </RadioGroup>
                  </FormControl>
                </FormItem>
              )}
            />
            {targeted && (
              <FormField
                control={form.control}
                name='recipients'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('User IDs')}</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        rows={2}
                        placeholder={t(
                          'Separate user IDs with commas, spaces or new lines.'
                        )}
                      />
                    </FormControl>
                    <FormDescription>
                      {t(
                        'Selected users ({{total}}), shown once per account across devices.',
                        {
                          total: formatNumber(recipients?.length ?? 0, locale),
                        }
                      )}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name='popup'
              render={({ field }) => (
                <FormItem>
                  <div className='flex flex-wrap items-center gap-3'>
                    <div className='flex items-center gap-2'>
                      <FormControl>
                        <Checkbox
                          checked={targeted || field.value}
                          disabled={targeted}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel>{t('Show as popup')}</FormLabel>
                    </div>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={async () => {
                        if (
                          await form.trigger(
                            [
                              'popupTitle',
                              'primaryLabel',
                              'cancelLabel',
                              'detailsTitle',
                              'detailsContent',
                              'confirmLabel',
                              'linkUrl',
                            ],
                            { shouldFocus: true }
                          )
                        ) {
                          const draft = form.getValues()
                          setPreviewAnnouncement(
                            popupEnabled
                              ? draft
                              : {
                                  ...draft,
                                  ...popupFields(
                                    { popupTitle: draft.popupTitle },
                                    t
                                  ),
                                }
                          )
                        }
                      }}
                    >
                      {t('Preview popup')}
                    </Button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            {popupEnabled && <AnnouncementPopupFields />}
            <FormField
              control={form.control}
              name='publishDate'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Publish Date')}</FormLabel>
                  <FormControl>
                    <DateTimePicker
                      value={field.value ? new Date(field.value) : undefined}
                      onChange={(date) =>
                        field.onChange(date ? date.toISOString() : '')
                      }
                      placeholder={t('Select publish date')}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Date and time when this announcement should be displayed'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='type'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Type')}</FormLabel>
                  <Select
                    items={typeOptions.map((option) => ({
                      value: option.value,
                      label: (
                        <div className='flex items-center gap-2'>
                          <div
                            className={`h-3 w-3 rounded-full ${option.color}`}
                          />
                          {option.label}
                        </div>
                      ),
                    }))}
                    onValueChange={field.onChange}
                    value={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue
                          placeholder={t('Select announcement type')}
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent alignItemWithTrigger={false}>
                      <SelectGroup>
                        {typeOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            <div className='flex items-center gap-2'>
                              <div
                                className={`h-3 w-3 rounded-full ${option.color}`}
                              />
                              {option.label}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='extra'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Extra Notes (Optional)')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t('Additional information')}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription className='flex flex-wrap justify-between gap-x-2'>
                    <span>
                      {t(
                        'Optional supplementary information (max 200 characters)'
                      )}
                    </span>
                    <span className='tabular-nums'>
                      {[...(field.value || '')].length} / 200
                    </span>
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
        </Form>
      </Dialog>

      {previewAnnouncement && (
        <AnnouncementPopup
          announcement={previewAnnouncement}
          onAcknowledge={() => setPreviewAnnouncement(null)}
        />
      )}

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Are you sure?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget === 'single'
                ? t('This announcement will be removed from the list.')
                : t('{{count}} announcements will be removed from the list.', {
                    count: selectedIds.length,
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
            <AlertDialogAction variant='destructive' onClick={confirmDelete}>
              {t('Delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  )
}
