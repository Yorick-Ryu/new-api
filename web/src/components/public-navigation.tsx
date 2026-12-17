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
  createContext,
  useContext,
  type ComponentProps,
  type ComponentType,
} from 'react'

type LinkProps = Omit<ComponentProps<'a'>, 'href'> & {
  to: string
  hash?: string
  disabled?: boolean
}

// Public surfaces are also rendered without the application's router.
export const publicNavigationContext = createContext<{
  Link: ComponentType<LinkProps>
  go: (href: string, replace?: boolean) => void
}>({
  Link({ to, hash, disabled, ...props }: LinkProps) {
    const href = hash ? `${to}#${hash}` : to
    return (
      <a
        {...props}
        href={disabled ? undefined : href}
        aria-disabled={disabled || undefined}
      />
    )
  },
  go: (href, replace) => {
    if (replace) window.location.replace(href)
    else window.location.assign(href)
  },
})

export function usePublicNavigation() {
  return useContext(publicNavigationContext)
}
