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
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  BadgeCheck,
  Gift,
  Headset,
  ShieldCheck,
  Trophy,
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { useDialog } from '@/hooks/use-dialog'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { campusGet, campusPost, useCampusStatus } from './api'
import { campusCardTypography } from './constants'
import { TopConsumerApplication } from './top-consumer-application'

export type TopConsumerOfferTheme = 'primary' | 'blue' | 'emerald' | 'amber'

export type TopConsumerOfferStyle = {
  theme?: TopConsumerOfferTheme
  badge?: string
  title?: string
  subtitle?: string
  cta_label?: string
}

type TopConsumerOfferStatus = {
  eligible: boolean
  rank?: number
  campaign_id?: string
  style?: TopConsumerOfferStyle
}

type TopConsumerOfferModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDismiss: () => void
  onApplyClick?: () => void
  rank?: number
  style?: TopConsumerOfferStyle
}

const THEME_STYLES: Record<
  TopConsumerOfferTheme,
  { badge: string; card: string; accent: string; button: string }
> = {
  primary: {
    badge: 'bg-primary/10 text-primary',
    card: 'bg-primary/5 ring-primary/20',
    accent: 'bg-primary/10 text-primary',
    button: '',
  },
  blue: {
    badge: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
    card: 'bg-blue-500/5 ring-blue-500/25',
    accent: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
    button:
      'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500',
  },
  emerald: {
    badge: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
    card: 'bg-emerald-500/5 ring-emerald-500/25',
    accent: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
    button:
      'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500',
  },
  amber: {
    badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    card: 'bg-amber-500/5 ring-amber-500/25',
    accent: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    button:
      'bg-amber-700 text-white hover:bg-amber-800 dark:bg-amber-400 dark:text-amber-950 dark:hover:bg-amber-300',
  },
}

function resolveTheme(theme?: string): TopConsumerOfferTheme {
  if (theme === 'blue' || theme === 'emerald' || theme === 'amber') {
    return theme
  }
  return 'primary'
}

const METRIC_PATTERN =
  /(\$\d+|100%|\d+%|9\s*折券?|10%\s*off|\b10\s*(?:位|人|份|people|spots|labmates)|\b1\s*(?:人|位|份))/gi

function EmphasizedText(props: {
  text: string
  className: string
}): ReactNode {
  const nodes: ReactNode[] = []
  let offset = 0
  for (const part of props.text.split(METRIC_PATTERN)) {
    const start = offset
    offset += part.length
    if (!part) continue
    if (METRIC_PATTERN.test(part)) {
      METRIC_PATTERN.lastIndex = 0
      nodes.push(
        <span
          key={`${start}:${part}`}
          className={cn('font-bold tabular-nums', props.className)}
        >
          {part}
        </span>
      )
    } else {
      METRIC_PATTERN.lastIndex = 0
      nodes.push(part)
    }
  }
  return nodes
}

export function TopConsumerOfferDialog(): ReactElement | null {
  const userId = useAuthStore((s) => s.auth.user?.id)
  if (!userId) return null
  return <UserOffer key={userId} userId={userId} />
}

function UserOffer(props: { userId: number }): ReactElement | null {
  const status = useCampusStatus()
  const siteAllowed = status.data?.site_allowed === true
  const offer = useQuery({
    queryKey: ['campus', 'top-consumer-offer', props.userId],
    queryFn: () => campusGet<TopConsumerOfferStatus>('self/top-consumer-offer'),
    enabled: siteAllowed,
    retry: false,
    meta: { errorToast: false, errorRedirect: false },
  })
  const campaignId = offer.data?.campaign_id?.trim() || 'v1'
  const storageKey = `top-consumer-offer-dismissed:${campaignId}:${props.userId}`
  const [dismissedKey, setDismissedKey] = useState<string | null>(null)
  const isDismissed =
    dismissedKey === storageKey ||
    (() => {
      try {
        return localStorage.getItem(storageKey) !== null
      } catch {
        return false
      }
    })()

  const [open, dialog] = useDialog()
  const eligible = siteAllowed && offer.data?.eligible === true && !isDismissed
  const reportedViewRef = useRef<string | null>(null)
  const reportedClickRef = useRef<string | null>(null)

  useEffect(() => {
    if (!eligible) {
      dialog.close()
      return
    }
    const selector = '[role="dialog"],[role="alertdialog"]'
    if (!document.querySelector(selector)) {
      dialog.open()
      return
    }
    // Wait for the current dialog to leave the DOM, including its exit animation.
    const observer = new MutationObserver(() => {
      if (document.querySelector(selector)) return
      observer.disconnect()
      dialog.open()
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [eligible, dialog])

  useEffect(() => {
    if (!open || !eligible || reportedViewRef.current === storageKey) return
    reportedViewRef.current = storageKey
    void campusPost('self/top-consumer-offer/event', {
      action: 'view',
      campaign_id: campaignId,
    }).catch(() => undefined)
  }, [open, eligible, storageKey, campaignId])

  function dismiss(): void {
    setDismissedKey(storageKey)
    try {
      localStorage.setItem(storageKey, '1')
    } catch {
      // Keep the dismissal for this visit if browser storage is blocked.
    }
  }

  function handleApplyClick(): void {
    if (reportedClickRef.current === storageKey) return
    reportedClickRef.current = storageKey
    void campusPost('self/top-consumer-offer/event', {
      action: 'click',
      campaign_id: campaignId,
    }).catch(() => undefined)
  }

  if (!eligible) return null
  return (
    <TopConsumerOfferModal
      open={open}
      rank={offer.data?.rank}
      style={offer.data?.style}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) dismiss()
      }}
      onDismiss={dismiss}
      onApplyClick={handleApplyClick}
    />
  )
}

export function TopConsumerOfferModal(
  props: TopConsumerOfferModalProps
): ReactElement {
  const { t } = useTranslation()
  const [applying, setApplying] = useState(false)
  const theme = THEME_STYLES[resolveTheme(props.style?.theme)]
  const badgeText =
    props.style?.badge?.trim() ||
    t('Exclusive perks for our 10 most active users')
  const titleText =
    props.style?.title?.trim() ||
    t(
      'You made the top 10! Earn partner commissions and get credits for your research group'
    )
  const subtitleText =
    props.style?.subtitle?.trim() ||
    t(
      'Thank you for using BeiAPI so regularly. Earn ongoing top-up commissions and unlock exclusive credits for your research group.'
    )
  const ctaText =
    props.style?.cta_label?.trim() ||
    t('Apply now · Scan to start your group and claim benefits')

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      onOpenChangeComplete={(open) => {
        if (!open) setApplying(false)
      }}
      contentClassName='bg-background text-foreground w-[calc(100%-2rem)] sm:max-w-4xl [&_[data-slot=badge]]:h-auto [&_[data-slot=badge]]:max-w-full [&_[data-slot=badge]]:whitespace-normal'
      headerClassName={applying ? 'sr-only' : 'pr-6'}
      titleClassName='flex flex-col items-start gap-2 text-lg leading-snug font-semibold tracking-tight sm:text-xl'
      title={
        applying ? (
          t('Apply on WeChat')
        ) : (
          <>
            <Badge className={theme.badge}>
              <Trophy aria-hidden='true' />
              {badgeText}
            </Badge>
            {titleText}
          </>
        )
      }
      description={!applying && subtitleText}
      footerClassName='flex-col sm:flex-wrap sm:items-center sm:py-4'
      footer={
        !applying && (
          <>
            <p className='text-muted-foreground flex items-center gap-2 text-xs sm:mr-auto'>
              <span
                aria-hidden='true'
                className='size-2 shrink-0 rounded-full bg-emerald-500'
              />
              <span>
                <EmphasizedText
                  text={t('10 spots ready to activate for your group')}
                  className='text-foreground text-sm'
                />
              </span>
            </p>
            <Button variant='outline' onClick={props.onDismiss}>
              {t('Not now')}
            </Button>
            <Button
              className={cn(
                'h-auto min-h-8 max-w-full whitespace-normal',
                theme.button
              )}
              onClick={() => {
                props.onApplyClick?.()
                setApplying(true)
              }}
            >
              {ctaText}
              <ArrowRight aria-hidden='true' data-icon='inline-end' />
            </Button>
          </>
        )
      }
    >
      {applying ? (
        <TopConsumerApplication onBack={() => setApplying(false)} />
      ) : (
        <OfferBenefits theme={theme} />
      )}
    </Dialog>
  )
}

function OfferBenefits(props: {
  theme: { card: string; accent: string }
}): ReactElement {
  const { t } = useTranslation()
  const benefits = [
    {
      audience: t('For you'),
      badge: t('Campus partner perks'),
      heading: t('Earn on every top-up with your personal code'),
      surface: props.theme.card,
      accent: props.theme.accent,
      metricText: 'text-primary text-[1.06em]',
      heroMetricText: 'text-primary text-xl font-extrabold sm:text-2xl',
      steps: [
        [t('Activate your code'), t('Link your campus partner account')],
        [t('Scan to link permanently'), t('Labmates sign up with your code')],
        [
          t('Earn on every top-up'),
          t('Automatic payouts you can withdraw or use for compute'),
        ],
      ],
      note: t(
        'BeiAPI pays your commission separately. Your labmates keep all their credits, and a few referrals can cover your daily compute costs.'
      ),
    },
    {
      audience: t('For your labmates'),
      badge: t('Up to 10 people'),
      heading: t('$18 in token credits per person'),
      coupon: t('+ 10% off the first top-up'),
      surface: 'bg-emerald-500/5 ring-emerald-500/25',
      accent: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
      metricText: 'text-emerald-700 dark:text-emerald-400 text-[1.06em]',
      heroMetricText:
        'text-emerald-600 dark:text-emerald-400 text-xl font-extrabold sm:text-2xl',
      steps: [
        [t('Start a private group chat'), t('Get support just for your lab')],
        [t('Join and link accounts'), t('Up to 10 labmates, $180 in total')],
        [
          t('Get credits and Skills'),
          t('$18 per account plus the full set of research Skills'),
        ],
      ],
      note: t(
        'Use your group chat and code to claim the credits and 10% discount. Direct sign-ups on the website do not qualify.'
      ),
    },
  ]
  const guarantees = [
    {
      icon: Headset,
      title: t('Full setup support'),
      detail: t('Bei helps with setup and troubleshooting in the chat'),
    },
    {
      icon: BadgeCheck,
      title: t('100% free'),
      detail: t(
        'No plan required. Each account gets credits without affecting your balance'
      ),
    },
    {
      icon: Gift,
      title: t('$18 as each person joins'),
      detail: t(
        'Each member gets credits immediately, without waiting for all 10'
      ),
    },
    {
      icon: ShieldCheck,
      title: t('Discreet group chat'),
      detail: t(
        'Only perks and technical support in the chat. Commissions stay private'
      ),
    },
  ]
  return (
    <div className='grid gap-4'>
      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
        {benefits.map((benefit) => (
          <Card key={benefit.audience} className={benefit.surface}>
            <CardHeader className='gap-2'>
              <div className='flex flex-wrap items-center gap-2 font-medium'>
                {benefit.audience}
                <Badge className={benefit.accent}>{benefit.badge}</Badge>
              </div>
              <h3 className='flex flex-wrap items-baseline gap-2 text-base font-semibold tracking-tight'>
                <span>
                  <EmphasizedText
                    text={benefit.heading}
                    className={benefit.heroMetricText}
                  />
                </span>
                {benefit.coupon && (
                  <Badge className='bg-amber-500/15 font-semibold text-amber-800 dark:text-amber-300'>
                    {benefit.coupon}
                  </Badge>
                )}
              </h3>
            </CardHeader>
            <CardContent>
              <ol className='grid gap-3'>
                {benefit.steps.map(([title, detail], index) => (
                  <li key={title} className='flex items-start gap-2.5'>
                    <IconBadge
                      size='xs'
                      className={cn(benefit.accent, 'text-xs font-semibold')}
                    >
                      {index + 1}
                    </IconBadge>
                    <div>
                      <p className='font-medium'>
                        <EmphasizedText
                          text={title}
                          className={benefit.metricText}
                        />
                      </p>
                      <p className={campusCardTypography.caption}>
                        <EmphasizedText
                          text={detail}
                          className={benefit.metricText}
                        />
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
            <CardFooter className='border-border text-muted-foreground mt-auto bg-transparent py-3 text-xs leading-5'>
              <span>
                <EmphasizedText
                  text={benefit.note}
                  className={benefit.metricText}
                />
              </span>
            </CardFooter>
          </Card>
        ))}
      </div>
      <div className='grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
        {guarantees.map((item) => (
          <Card key={item.title} className='gap-1.5 p-3'>
            <h3 className='flex items-start gap-1.5 text-sm font-semibold'>
              <item.icon
                aria-hidden='true'
                className='text-primary mt-0.5 size-4 shrink-0'
              />
              <span>
                <EmphasizedText
                  text={item.title}
                  className='text-primary text-[1.08em]'
                />
              </span>
            </h3>
            <p className={campusCardTypography.caption}>
              <EmphasizedText
                text={item.detail}
                className='text-foreground font-semibold'
              />
            </p>
          </Card>
        ))}
      </div>
    </div>
  )
}
