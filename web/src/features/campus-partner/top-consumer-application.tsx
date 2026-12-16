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
import { ArrowLeft, MessageCircle } from 'lucide-react'
import { useId, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { campusCardTypography } from './constants'

function WeChatAccounts(): ReactElement {
  const { t } = useTranslation()
  const accounts = [
    {
      id: 'primary',
      label: t('Main WeChat'),
      name: t('Bei Loves Life (Bei in Grad School)'),
      avatar: '/beiapi-assets/wechat-primary-avatar.png',
      qr: '/beiapi-assets/wechat-primary-qr.png',
    },
    {
      id: 'backup',
      label: t('Backup WeChat'),
      name: t('Bei in Grad School'),
      avatar: '/beiapi-assets/wechat-backup-avatar.png',
      qr: '/beiapi-assets/wechat-backup-qr.png',
    },
  ]
  return (
    <Tabs defaultValue='primary' className='min-w-0 gap-3'>
      <TabsList
        className='w-full group-data-horizontal/tabs:h-auto'
        aria-label={t('WeChat account')}
      >
        {accounts.map((account) => (
          <TabsTrigger
            key={account.id}
            value={account.id}
            className='min-h-7 text-xs whitespace-normal'
          >
            {account.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {accounts.map((account) => (
        <TabsContent key={account.id} value={account.id}>
          <Card>
            <CardHeader className='flex items-center gap-2.5'>
              <Avatar size='lg'>
                <AvatarImage src={account.avatar} alt='' />
                <AvatarFallback>
                  <MessageCircle aria-hidden='true' />
                </AvatarFallback>
              </Avatar>
              <div>
                <p className='font-medium'>{account.name}</p>
                <p className={campusCardTypography.caption}>
                  {t('Scan to add Bei')}
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <img
                className='ring-border mx-auto aspect-square w-full max-w-56 rounded-lg bg-white object-contain p-2 ring-1'
                width={224}
                height={224}
                src={account.qr}
                alt={t('WeChat QR code for {{name}}', { name: account.name })}
              />
            </CardContent>
          </Card>
        </TabsContent>
      ))}
    </Tabs>
  )
}

function VerificationNote(): ReactElement {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const inputId = useId()
  const [groupName, setGroupName] = useState<string>()
  const [count, setCount] = useState(5)
  const defaultName = t('Research group')
  const remarkText = t('{{group}}+about {{people}} people', {
    group: groupName?.trim() || defaultName,
    people: formatNumber(count, locale),
  })

  return (
    <Card className='bg-muted/50 ring-border gap-3 p-3'>
      <Label htmlFor={inputId} className='leading-5'>
        {t('Friend request note: “Research group + expected size”')}
      </Label>
      <div className='flex flex-wrap gap-2'>
        {[3, 5, 8, 10].map((size) => (
          <Button
            key={size}
            size='sm'
            className='rounded-full'
            variant={size === count ? 'default' : 'outline'}
            aria-pressed={size === count}
            onClick={() => setCount(size)}
          >
            {t('{{people}} people', { people: formatNumber(size, locale) })}
          </Button>
        ))}
      </div>
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          id={inputId}
          className='bg-background basis-full sm:w-32 sm:basis-auto'
          placeholder={defaultName}
          value={groupName ?? defaultName}
          onChange={(event) => setGroupName(event.target.value)}
        />
        <output
          htmlFor={inputId}
          className='min-w-0 flex-1 text-sm font-medium wrap-anywhere'
        >
          {remarkText}
        </output>
        <CopyButton
          variant='default'
          size='sm'
          value={remarkText}
          aria-label={t('Copy note')}
        >
          {t('Copy note')}
        </CopyButton>
      </div>
    </Card>
  )
}

export function TopConsumerApplication(props: {
  onBack: () => void
}): ReactElement {
  const { t } = useTranslation()
  const steps = [
    [
      t('Link your campus partner code'),
      t('Earn automatic commission on every top-up by linked labmates'),
    ],
    [
      t('Create a private WeChat group for your lab'),
      t('Up to 10 people, each with $18 in token credits'),
    ],
    [
      t('Free setup and ongoing support'),
      t(
        'Bei handles installation and answers questions in the chat at no cost'
      ),
    ],
  ]
  return (
    <div className='grid gap-5'>
      <div className='flex flex-wrap items-center justify-between gap-2 pr-6'>
        <Button autoFocus variant='ghost' size='sm' onClick={props.onBack}>
          <ArrowLeft aria-hidden='true' data-icon='inline-start' />
          {t('Back to benefits')}
        </Button>
        <Badge className='bg-primary/10 text-primary'>
          {t('Your top 10 spot is reserved')}
        </Badge>
      </div>
      <div className='grid grid-cols-1 gap-5 md:grid-cols-[260px_1fr]'>
        <WeChatAccounts />
        <div className='grid min-w-0 gap-4'>
          <div className='grid gap-1'>
            <p className='text-muted-foreground text-sm'>
              {t('Add Bei on WeChat for personal help with the following')}
            </p>
            <h3 className={campusCardTypography.title}>
              {t(
                'Get your partner code and a private WeChat group for your lab'
              )}
            </h3>
          </div>
          <ol className='grid gap-2'>
            {steps.map(([title, detail], index) => (
              <li key={title}>
                <Card className='flex-row items-center gap-3 p-3'>
                  <IconBadge tone='primary' size='sm' className='font-semibold'>
                    {index + 1}
                  </IconBadge>
                  <div>
                    <p className='font-medium'>{title}</p>
                    <p className={campusCardTypography.caption}>{detail}</p>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
          <VerificationNote />
        </div>
      </div>
    </div>
  )
}
