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
import logo from '@/assets/brand/beiapi.svg'

export const downloadPageUrl = 'https://codexbei.xiaobeiapi.com/downloads/'

export const installationGuideUrl = 'https://docs.beiapi.top/guide/codexbei'

export const homepageVideoUrl =
  'https://assets.xiaobeiapi.com/videos/codexbei-4k.mp4'

export function useSystemConfig() {
  return {
    systemName: '小北科研API',
    logo,
    footerHtml: '',
    demoSiteEnabled: false,
  }
}

export function useStatus() {
  return {
    status: { user_agreement_enabled: true, privacy_policy_enabled: true },
  }
}
