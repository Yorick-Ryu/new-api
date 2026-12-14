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
  Activity,
  BookOpen,
  Box,
  ChartNoAxesCombined,
  ClipboardList,
  CreditCard,
  Crown,
  FileText,
  Gift,
  GraduationCap,
  HeartPulse,
  ImagePlus,
  Key,
  LayoutDashboard,
  ListTodo,
  MessageSquare,
  MessageSquareText,
  PlugZap,
  Radio,
  ServerCog,
  Settings,
  ShieldCheck,
  Ticket,
  User,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SidebarBadges, SidebarData } from '@/components/layout/types'
import { useCampusStatus } from '@/features/campus-partner/api'
import { useIsMainSite } from '@/hooks/use-status'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

/**
 * Root navigation groups for the application sidebar.
 *
 * These are shown when the URL does not match any nested sidebar view
 * registered in `layout/lib/sidebar-view-registry.ts`.
 */
export function useSidebarData(badges: SidebarBadges = {}): SidebarData {
  const { t } = useTranslation()
  const role = useAuthStore((state) => state.auth.user?.role)
  const mainSite = useIsMainSite()
  const campus = useCampusStatus()
  const campusSiteAllowed = campus.data?.site_allowed === true

  return {
    navGroups: [
      {
        id: 'chat',
        title: t('Workbench'),
        items: [
          {
            title: t('Playground'),
            url: '/playground',
            icon: MessageSquareText,
          },
          {
            title: t('Image generation'),
            url: '/image-studio',
            icon: ImagePlus,
          },
          ...(campusSiteAllowed && campus.isSuccess && campus.data.enabled
            ? [
                {
                  title: t('Campus Partner'),
                  url: '/campus-partner',
                  icon: GraduationCap,
                  badge: t('Up to 50%'),
                  badgePlacement: 'inline' as const,
                },
              ]
            : []),
          ...(mainSite
            ? [
                {
                  title: t('Academic Skills Hub'),
                  url: '/skills',
                  icon: BookOpen,
                },
              ]
            : []),
          {
            title: t('Chat'),
            icon: MessageSquare,
            type: 'chat-presets',
          },
        ],
      },
      {
        id: 'general',
        title: t('General'),
        items: [
          {
            title: t('Overview'),
            url: '/dashboard/overview',
            icon: Activity,
          },
          {
            title: t('Dashboard'),
            url: '/dashboard/models',
            icon: LayoutDashboard,
          },
          {
            title: t('Service status'),
            url: '/service-status',
            icon: HeartPulse,
          },
          {
            title: t('API Keys'),
            url: '/keys',
            icon: Key,
          },
          {
            title: t('Usage Logs'),
            url: '/usage-logs/common',
            icon: FileText,
          },
          {
            title: t('Audit Logs'),
            url: '/usage-logs/audit',
            icon: ClipboardList,
          },
          {
            title: t('Task Logs'),
            url: '/usage-logs/task',
            activeUrls: ['/usage-logs/drawing'],
            configUrls: ['/usage-logs/drawing', '/usage-logs/task'],
            icon: ListTodo,
          },
        ],
      },
      {
        id: 'personal',
        title: t('Personal'),
        items: [
          {
            title: t('Wallet'),
            url: '/wallet',
            icon: Wallet,
          },
          {
            title: t('Redeem Code'),
            url: '/redeem',
            icon: Gift,
          },
          {
            title: t('Subscription Plans'),
            url: '/subscription-plans',
            icon: Crown,
          },
          {
            title: t('Profile'),
            url: '/profile',
            icon: User,
          },
          {
            title: t('Security & Access'),
            url: '/security',
            icon: ShieldCheck,
          },
        ],
      },
      {
        id: 'admin',
        title: t('Admin'),
        items: [
          {
            title: t('Channels'),
            url: '/channels',
            icon: Radio,
          },
          {
            title: t('Business'),
            url: '/business',
            icon: ChartNoAxesCombined,
            requiredRole: ROLE.ADMIN,
          },
          {
            title: t('Models'),
            url: '/models/metadata',
            icon: Box,
          },
          {
            title: t('Users'),
            url: '/users',
            icon: Users,
          },
          {
            title: t('Subscriptions'),
            url: '/subscriptions',
            icon: CreditCard,
          },
          {
            title: t('Redemption Codes'),
            url: '/redemption-codes',
            icon: Ticket,
          },
          ...(campusSiteAllowed
            ? [
                {
                  title: t('Partners'),
                  url: '/campus-admin',
                  icon: GraduationCap,
                  requiredRole: ROLE.ADMIN,
                },
              ]
            : []),
          {
            title: t('System Info'),
            url: '/system-info',
            icon: ServerCog,
            requiredRole: ROLE.SUPER_ADMIN,
          },
          {
            title: t('Plugins'),
            url: '/task-plugins',
            icon: PlugZap,
            requiredRole: ROLE.SUPER_ADMIN,
          },
          {
            title: t('Request processing'),
            url: '/request-processing',
            icon: Workflow,
            requiredRole: ROLE.SUPER_ADMIN,
          },
          {
            title: t('System Settings'),
            url:
              role === ROLE.ADMIN
                ? '/system-settings/operations/service-status'
                : '/system-settings/site',
            configUrls: ['/system-settings/site'],
            activeUrls: ['/system-settings'],
            icon: Settings,
            requiredRole: ROLE.SUPER_ADMIN,
            // Model pricing lives in System Settings.
            badge: badges.modelPricing,
          },
        ],
      },
    ],
  }
}
