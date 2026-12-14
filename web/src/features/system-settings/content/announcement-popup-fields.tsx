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
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import {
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
import { Textarea } from '@/components/ui/textarea'
import { primaryPlaceholder } from '@/lib/announcement-popup'

import type { AnnouncementFormValues } from '../lib/announcement-validation'

function PopupInput({
  name,
  label,
  placeholder,
}: {
  name:
    | 'primaryLabel'
    | 'cancelLabel'
    | 'confirmLabel'
    | 'detailsTitle'
    | 'linkUrl'
  label: string
  placeholder: string
}) {
  const { control } = useFormContext<AnnouncementFormValues>()
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className='min-w-0'>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...field} placeholder={placeholder} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

export function AnnouncementPopupFields() {
  const { t } = useTranslation()
  const { control, watch } = useFormContext<AnnouncementFormValues>()
  const action = watch('popupAction')
  return (
    <div className='space-y-4 rounded-lg border p-4'>
      <FormField
        control={control}
        name='popupAction'
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('Primary button action')}</FormLabel>
            <FormControl>
              <RadioGroup
                className='flex flex-wrap gap-x-5 gap-y-3'
                value={field.value}
                onValueChange={field.onChange}
              >
                <Label htmlFor='popup-close'>
                  <RadioGroupItem id='popup-close' value='close' />
                  {t('Close popup')}
                </Label>
                <Label htmlFor='popup-details'>
                  <RadioGroupItem id='popup-details' value='details' />
                  {t('Open second popup')}
                </Label>
                <Label htmlFor='popup-link'>
                  <RadioGroupItem id='popup-link' value='link' />
                  {t('Open link')}
                </Label>
              </RadioGroup>
            </FormControl>
          </FormItem>
        )}
      />
      <div className='grid gap-4 sm:grid-cols-2'>
        <PopupInput
          name='primaryLabel'
          label={t('Primary button text')}
          placeholder={primaryPlaceholder(action, t)}
        />
        <PopupInput
          name='cancelLabel'
          label={t('Cancel button text')}
          placeholder={
            action === 'close' ? t('Leave blank to hide') : t('Not now')
          }
        />
      </div>
      {action === 'link' && (
        <PopupInput
          name='linkUrl'
          label={t('Link URL (opens in a new tab)')}
          placeholder='https://example.com'
        />
      )}
      {action === 'details' && (
        <div className='space-y-4 border-t pt-4'>
          <div className='grid gap-4 sm:grid-cols-2'>
            <PopupInput
              name='detailsTitle'
              label={t('Second popup title')}
              placeholder={t('Details')}
            />
            <PopupInput
              name='confirmLabel'
              label={t('Confirm button text')}
              placeholder={t('I understand')}
            />
          </div>
          <FormField
            control={control}
            name='detailsContent'
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('Second popup content')}</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    rows={4}
                    placeholder='![QR](https://example.com/qr.png)'
                  />
                </FormControl>
                <FormDescription className='flex flex-wrap justify-between gap-x-2'>
                  <span>
                    {t(
                      'Enter Markdown or paste a single image URL to display the image.'
                    )}
                  </span>
                  <span className='tabular-nums'>
                    {[...field.value.trim()].length} / 500
                  </span>
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}
    </div>
  )
}
