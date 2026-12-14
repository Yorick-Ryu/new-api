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
import { getSetupStatus } from '@/features/setup/api'

import { getHomePageContent } from './api'

// The public shell is only emitted on the native homepage. Consume each
// request once, so later visits still check the latest server configuration.
let setup: ReturnType<typeof getSetupStatus> | undefined
let content: ReturnType<typeof getHomePageContent> | undefined

export function startHomeRequests() {
  setup = getSetupStatus()
  content = getHomePageContent()
  // The route and hook below own error handling, even if a request rejects
  // before the language bundle has loaded.
  void setup.catch(() => {})
  void content.catch(() => {})
}

export function takeSetupRequest() {
  const request = setup
  setup = undefined
  return request
}

export function takeContentRequest() {
  const request = content
  content = undefined
  return request
}

export function dismissHomeShell() {
  document.querySelector('#home-shell')?.remove()
  document.querySelector('#home-critical')?.remove()
}
