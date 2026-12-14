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
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowUpRight01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { CODEX_INSTALLATION_GUIDE_URL } from '../constants'
import { InstallationVideo } from './installation-video'

type HomeHeroProps = {
  systemName: string
  signInLink: ReactElement
  serviceOpen?: boolean
  onServiceClick?: () => void
}

// Render the same hero at build time and when the interactive route takes over.
export function HomeHero({
  systemName,
  signInLink,
  serviceOpen = false,
  onServiceClick,
}: HomeHeroProps) {
  const { t } = useTranslation()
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
              render={signInLink}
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
    </>
  )
}
