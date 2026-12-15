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
  Agreement01Icon,
  ArrowRight01Icon,
  BankIcon,
  GiftIcon,
  UserGroupIcon,
  ArrowRight02Icon,
  ArrowUpRight01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { usePublicNavigation } from '@/components/public-navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

import { CODEX_INSTALLATION_GUIDE_URL } from '../constants'
import { InstallationVideo } from './installation-video'

type HomeHeroProps = {
  systemName: string
  serviceOpen: boolean
  onServiceClick: () => void
  communityOpen: boolean
  onCommunityClick: () => void
}

// Render the same hero at build time and when the interactive route takes over.
export function HomeHero({
  systemName,
  serviceOpen,
  onServiceClick,
  communityOpen,
  onCommunityClick,
}: HomeHeroProps) {
  const { t } = useTranslation()
  const { Link } = usePublicNavigation()
  return (
    <>
      <div className='hero-backdrop' aria-hidden='true' />
      <div className='hero-grid' aria-hidden='true' />
      <div className='wrap hero-inner'>
        <div className='hero-intro'>
          <p className='hero-eyebrow hero-enter hero-enter-1'>
            <span className='hero-beacon' aria-hidden='true'>
              <span className='hero-beacon-ring' />
              <span className='hero-beacon-dot' />
            </span>
            <span>{t('AI tools and access services for researchers')}</span>
          </p>
          <h1 className='hero-h1 hero-enter hero-enter-2' id='hero-title'>
            {systemName}
          </h1>
          <p className='hero-copy hero-enter hero-enter-3'>
            {t(
              'AI tool access, setup guidance and support for graduate students, PhD students and researchers, helping with literature, academic writing, code debugging and data analysis.'
            )}
          </p>
          <ul
            className='hero-tags hero-enter hero-enter-4'
            aria-label={t('Key features')}
          >
            <li>{t('Research workflow support')}</li>
            <li>{t('Tool setup guidance')}</li>
            <li>{t('Tutorials and support')}</li>
          </ul>
          <div className='btn-row hero-enter hero-enter-5'>
            <Button
              className='btn btn-primary btn-arrow-group'
              variant='default'
              role='link'
              render={<Link to='/sign-in' />}
            >
              {t('Get started')}
              <HugeiconsIcon
                icon={ArrowRight02Icon}
                aria-hidden='true'
                className='btn-arrow'
              />
            </Button>
            <Button
              className='btn btn-outline'
              type='button'
              aria-haspopup='dialog'
              aria-expanded={serviceOpen}
              variant='outline'
              onClick={onServiceClick}
            >
              {t('About the service')}
            </Button>
          </div>
          <nav
            className='hero-shortcuts hero-enter hero-enter-6'
            aria-label={t('Guides and rewards')}
          >
            <a
              className='hero-shortcut'
              href={CODEX_INSTALLATION_GUIDE_URL}
              target='_blank'
              rel='noopener noreferrer'
            >
              <span className='shortcut-title'>
                <span>{t('Codex installation guide')}</span>
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  aria-hidden='true'
                  className='shortcut-arrow'
                />
              </span>
              <span className='shortcut-desc'>
                {t('Installation and one-click setup')}
              </span>
            </a>
            <a className='hero-shortcut' href='#campus-partner'>
              <span className='shortcut-title'>
                <span>{t('Campus partners')}</span>
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  aria-hidden='true'
                  className='shortcut-arrow shortcut-arrow-inline'
                />
              </span>
              <span className='shortcut-desc'>
                {t('Savings for friends. Commission for you.')}
              </span>
            </a>
          </nav>
        </div>
        <div
          className='hero-visual hero-enter hero-enter-visual'
          aria-label={t('Codex installation video')}
        >
          <InstallationVideo />
        </div>
      </div>
      <section
        className='wrap hero-services'
        aria-labelledby='hero-services-title'
        data-reveal=''
      >
        <div className='hero-services-head'>
          <h2 className='hero-services-title' id='hero-services-title'>
            {t('Research AI access for labs and businesses')}
          </h2>
          <Button
            className='hero-consult-btn btn-arrow-group'
            type='button'
            aria-haspopup='dialog'
            aria-expanded={communityOpen}
            variant='ghost'
            onClick={onCommunityClick}
          >
            {t('Discuss a partnership')}
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              aria-hidden='true'
              className='btn-arrow'
            />
          </Button>
        </div>
        <div className='hero-services-row'>
          <Card className='hero-service-item'>
            <span className='hero-service-icon' aria-hidden='true'>
              <HugeiconsIcon icon={BankIcon} aria-hidden='true' />
            </span>
            <span className='hero-service-copy'>
              <strong>{t('Centralized purchasing')}</strong>
              <span>{t('Business bank transfers supported')}</span>
            </span>
          </Card>
          <Card className='hero-service-item'>
            <span className='hero-service-icon' aria-hidden='true'>
              <HugeiconsIcon icon={UserGroupIcon} aria-hidden='true' />
            </span>
            <span className='hero-service-copy'>
              <strong>{t('Team access')}</strong>
              <span>{t('Shared setup and guidance')}</span>
            </span>
          </Card>
          <Card className='hero-service-item'>
            <span className='hero-service-icon' aria-hidden='true'>
              <HugeiconsIcon icon={Agreement01Icon} aria-hidden='true' />
            </span>
            <span className='hero-service-copy'>
              <strong>{t('Partnership support')}</strong>
              <span>
                {t('For research groups, laboratories and businesses')}
              </span>
            </span>
          </Card>
        </div>
      </section>
      <a
        className='wrap hero-referral'
        href='#campus-partner'
        aria-label={t('View the campus partner program and how to join')}
        data-reveal=''
      >
        <span className='hero-referral-copy'>
          <span className='hero-referral-icon-wrap' aria-hidden='true'>
            <HugeiconsIcon
              icon={GiftIcon}
              aria-hidden='true'
              className='hero-referral-icon'
            />
          </span>
          <span>
            {t('Campus partners:')}
            <strong>
              {t(
                'Friends get a 5% discount coupon; you earn up to 50% commission'
              )}
            </strong>
          </span>
        </span>
        <span className='hero-referral-link'>
          <span>{t('How to participate')}</span>
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            aria-hidden='true'
            className='hero-referral-arrow'
          />
        </span>
      </a>
    </>
  )
}
