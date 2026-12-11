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
import { useState } from 'react'

import { useCampus, useCampusStatus } from './api'

export function useCouponSelection() {
  const overview = useCampus()
  const status = useCampusStatus()
  const [choice, setChoice] = useState<boolean | null>(null)
  const available =
    status.data?.site_allowed === true &&
    overview.data?.member.coupon_state === 'available'
  return [available && (choice ?? true), setChoice] as const
}
