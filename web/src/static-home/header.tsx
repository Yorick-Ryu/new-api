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
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import logo from '@/assets/brand/beiapi.svg'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { BookmarkNavButton } from './bookmark-keeper'
import { Link } from './link'
import { downloadPageUrl, installationGuideUrl } from './site-config'

const navigation = [
  { label: 'Home', to: '/' },
  { label: 'Console', to: '/dashboard' },
  { label: 'Model Square', to: '/pricing' },
  { label: 'Top-up Plans', to: '/plans' },
  { label: 'Docs', to: installationGuideUrl },
  { label: 'Download CodexBei', to: downloadPageUrl },
]

export function Header() {
  const { t } = useTranslation()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 20)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <header className='pointer-events-none fixed inset-x-0 top-0 z-50'>
      <div
        className={cn(
          'pointer-events-auto mx-auto transition-all duration-700',
          scrolled ? 'max-w-5xl px-3 pt-3' : 'max-w-7xl px-4 md:px-6'
        )}
      >
        <nav
          aria-label={t('Navigation', { defaultValue: '主导航' })}
          className={cn(
            'flex flex-wrap items-center justify-between gap-x-2 transition-all duration-700 lg:flex-nowrap',
            scrolled
              ? 'bg-background/90 ring-border/60 min-h-12 rounded-2xl px-3 shadow-sm ring-1 backdrop-blur-2xl'
              : 'min-h-16 px-2'
          )}
        >
          <Link
            to='/'
            className='flex h-12 items-center gap-2.5 text-sm font-semibold tracking-tight lg:flex-1'
          >
            <img src={logo} className='size-7 rounded-lg' alt='' />
            小北科研API
          </Link>
          <div className='order-last flex w-full min-w-0 gap-0.5 overflow-x-auto pb-1 lg:order-none lg:w-auto lg:pb-0'>
            {navigation.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className='text-muted-foreground hover:text-foreground hover:bg-accent shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors lg:text-sm'
              >
                {t(item.label)}
              </Link>
            ))}
          </div>
          <div className='flex items-center justify-end gap-1.5 lg:flex-1'>
            <BookmarkNavButton />
            <ThemeSwitch />
            <Button
              size='sm'
              className='h-8 rounded-lg px-3.5 text-xs font-medium'
              role='link'
              render={<Link to='/sign-in' />}
            >
              {t('Sign in')}
            </Button>
          </div>
        </nav>
      </div>
    </header>
  )
}
