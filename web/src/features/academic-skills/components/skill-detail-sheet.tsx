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
import { Link } from '@tanstack/react-router'
import { ArrowRight, ExternalLink, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { SETUP_GUIDE_URL } from '../constants'
import {
  formatLicense,
  formatSignedNumber,
  getPlatformLabel,
  safeExternalUrl,
} from '../lib/utils'
import type { FeaturedPick, HistoryPoint, SkillRepo } from '../types'
import { HistoryChart } from './history-chart'
import { RepoTags } from './repo-tags'
import { PlatformIcon } from './skill-icons'

interface SkillDetailSheetProps {
  repo: SkillRepo | null
  featuredPick?: FeaturedPick
  seriesByRepo: Map<string, HistoryPoint[]>
  onOpenChange: (open: boolean) => void
}

type GuideTool = 'claude-code' | 'codex'

interface CodeSnippetProps {
  label: string
  value: string
}

function CodeSnippet(props: CodeSnippetProps) {
  const { t } = useTranslation()

  return (
    <div className='bg-muted/40 border-border/70 overflow-hidden rounded-lg border'>
      <div className='border-border/60 flex items-center justify-between border-b px-3 py-1.5'>
        <span className='text-muted-foreground text-xs font-medium'>
          {props.label}
        </span>
        <CopyButton
          value={props.value}
          size='sm'
          variant='ghost'
          className='h-6 gap-1 px-2 text-xs'
          iconClassName='size-3'
          aria-label={t('academicSkills.detail.copySnippet', {
            label: props.label,
          })}
        >
          <span>{t('academicSkills.detail.copy')}</span>
        </CopyButton>
      </div>
      <pre className='text-foreground overflow-x-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all'>
        {props.value}
      </pre>
    </div>
  )
}

export function SkillDetailSheet(props: SkillDetailSheetProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  const repo = props.repo
  const defaultTool: GuideTool =
    repo &&
    Array.isArray(repo.agents) &&
    repo.agents.includes('codex') &&
    !repo.agents.includes('claude-code')
      ? 'codex'
      : 'claude-code'

  const [activeTool, setActiveTool] = useState<GuideTool>(defaultTool)

  useEffect(() => {
    setActiveTool(defaultTool)
  }, [defaultTool, repo?.repo])

  if (!repo) return null

  const githubUrl = safeExternalUrl(repo.url)
  const homepageUrl = safeExternalUrl(repo.homepage)
  const topics = Array.isArray(repo.topics) ? repo.topics : []
  const agents = Array.isArray(repo.agents) ? repo.agents : []

  const metrics = [
    {
      label: t('academicSkills.table.stars'),
      value: formatNumber(repo.stars, locale),
    },
    {
      label: t('academicSkills.metrics.delta7d'),
      value: formatSignedNumber(repo.star_delta_7d, locale),
    },
    {
      label: t('academicSkills.metrics.delta30d'),
      value: formatSignedNumber(repo.star_delta_30d, locale),
    },
    {
      label: t('academicSkills.metrics.forks'),
      value:
        repo.forks != null ? formatNumber(repo.forks, locale) : '—',
    },
    {
      label: t('academicSkills.table.skills'),
      value:
        repo.skills_count != null
          ? formatNumber(repo.skills_count, locale)
          : '—',
    },
    {
      label: t('academicSkills.metrics.license'),
      value: formatLicense(repo),
    },
    {
      label: t('academicSkills.table.lastPush'),
      value: repo.last_push_date || '—',
    },
  ]

  const renderGuideTab = (tool: GuideTool) => {
    const toolName = tool === 'claude-code' ? 'Claude Code' : 'Codex'
    const cliCmd = tool === 'claude-code' ? 'claude' : 'codex'
    const setupInstruction = t('academicSkills.guide.setupInstruction', {
      tool: toolName,
    })
    const firstRunCommand = `${cliCmd} '${setupInstruction}'`
    const usagePrompt = t('academicSkills.guide.usagePrompt', {
      repo: repo.repo,
      tool: toolName,
    })

    return (
      <div className='space-y-3 pt-2'>
        <p className='text-muted-foreground text-xs leading-relaxed'>
          {t('academicSkills.guide.description', { tool: toolName })}
        </p>
        <CodeSnippet
          label={t('academicSkills.guide.firstRunLabel')}
          value={firstRunCommand}
        />
        <CodeSnippet
          label={t('academicSkills.guide.usagePromptLabel')}
          value={usagePrompt}
        />
      </div>
    )
  }

  return (
    <Sheet open={Boolean(repo)} onOpenChange={props.onOpenChange}>
      <SheetContent
        side='right'
        className='w-full overflow-y-auto p-0 sm:max-w-2xl'
      >
        <SheetHeader className='border-border/60 border-b px-6 pt-6 pb-4 text-left'>
          <SheetTitle className='pr-8 font-mono text-base break-all sm:text-lg'>
            {repo.repo}
          </SheetTitle>
          <SheetDescription className='text-muted-foreground text-sm leading-relaxed'>
            {repo.description || t('academicSkills.detail.noDescription')}
          </SheetDescription>
          <div className='pt-1'>
            <RepoTags
              repo={repo}
              featuredPick={props.featuredPick}
              detailMode
            />
          </div>
          {(githubUrl || homepageUrl) && (
            <div className='flex flex-wrap items-center gap-2 pt-2'>
              {githubUrl && (
                <Button
                  size='sm'
                  variant='outline'
                  render={
                    <a
                      href={githubUrl}
                      target='_blank'
                      rel='noopener noreferrer'
                    />
                  }
                >
                  <span>GitHub</span>
                  <ExternalLink className='size-3.5' aria-hidden='true' />
                </Button>
              )}
              {homepageUrl && (
                <Button
                  size='sm'
                  variant='outline'
                  render={
                    <a
                      href={homepageUrl}
                      target='_blank'
                      rel='noopener noreferrer'
                    />
                  }
                >
                  <span>{t('academicSkills.detail.homepage')}</span>
                  <ExternalLink className='size-3.5' aria-hidden='true' />
                </Button>
              )}
            </div>
          )}
        </SheetHeader>

        <div className='space-y-6 px-6 py-5'>
          <dl className='grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className='bg-muted/30 border-border/60 rounded-lg border px-3 py-2.5'
              >
                <dt className='text-muted-foreground text-[11px]'>
                  {metric.label}
                </dt>
                <dd className='text-foreground mt-0.5 font-mono text-sm font-semibold tabular-nums'>
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>

          <section className='space-y-2'>
            <h3 className='text-foreground text-sm font-semibold'>
              {t('academicSkills.detail.starsHistory')}
            </h3>
            <HistoryChart
              repos={[repo]}
              seriesByRepo={props.seriesByRepo}
              relative={false}
            />
          </section>

          <section className='space-y-2'>
            <h3 className='text-foreground text-sm font-semibold'>
              {t('academicSkills.detail.topics')}
            </h3>
            {topics.length > 0 ? (
              <div className='flex flex-wrap gap-1.5'>
                {topics.map((topic) => (
                  <Badge key={topic} variant='secondary' className='font-normal'>
                    {topic}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className='text-muted-foreground text-xs'>
                {t('academicSkills.common.noRecord')}
              </p>
            )}
          </section>

          <section className='space-y-2'>
            <h3 className='text-foreground text-sm font-semibold'>
              {t('academicSkills.detail.supportedPlatforms')}
            </h3>
            {agents.length > 0 ? (
              <div className='flex flex-wrap gap-1.5'>
                {agents.map((agent) => (
                  <Badge
                    key={agent}
                    variant='outline'
                    className='gap-1.5 font-normal'
                  >
                    <PlatformIcon platform={agent} size={13} />
                    <span>{getPlatformLabel(agent)}</span>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className='text-muted-foreground text-xs'>
                {t('academicSkills.common.noRecord')}
              </p>
            )}
          </section>

          {props.featuredPick && (
            <section className='border-primary/25 bg-primary/5 space-y-3 rounded-lg border p-4'>
              <div className='flex flex-wrap items-center gap-2'>
                <Sparkles
                  className='text-primary size-4 shrink-0'
                  aria-hidden='true'
                />
                <h3 className='text-foreground text-sm font-semibold'>
                  {t('academicSkills.detail.beiapiFeatured')}
                </h3>
                {props.featuredPick.badge && (
                  <Badge
                    variant='default'
                    className='bg-primary/15 text-primary border-primary/25 border font-medium'
                  >
                    {props.featuredPick.badge}
                  </Badge>
                )}
              </div>

              {props.featuredPick.beiapi_use_case && (
                <p className='text-foreground/90 text-xs leading-relaxed'>
                  {props.featuredPick.beiapi_use_case}
                </p>
              )}

              {Array.isArray(props.featuredPick.beiapi_recommended_models) &&
                props.featuredPick.beiapi_recommended_models.length > 0 && (
                  <div className='space-y-1.5'>
                    <div className='text-muted-foreground text-xs font-medium'>
                      {t('academicSkills.detail.recommendedModels')}
                    </div>
                    <div className='flex flex-wrap gap-1.5'>
                      {props.featuredPick.beiapi_recommended_models.map(
                        (model) => (
                          <Badge key={model} variant='secondary'>
                            {model}
                          </Badge>
                        )
                      )}
                    </div>
                  </div>
                )}

              {props.featuredPick.install_hint && (
                <CodeSnippet
                  label={t('academicSkills.detail.installHint')}
                  value={props.featuredPick.install_hint}
                />
              )}
            </section>
          )}

          <section className='border-border/70 bg-card space-y-3 rounded-lg border p-4'>
            <h3 className='text-foreground text-sm font-semibold'>
              {t('academicSkills.guide.title')}
            </h3>

            <Tabs
              value={activeTool}
              onValueChange={(value) => {
                if (value === 'claude-code' || value === 'codex') {
                  setActiveTool(value)
                }
              }}
            >
              <TabsList>
                <TabsTrigger value='claude-code' className='gap-1.5'>
                  <PlatformIcon platform='claude-code' size={14} />
                  <span>Claude Code</span>
                </TabsTrigger>
                <TabsTrigger value='codex' className='gap-1.5'>
                  <PlatformIcon platform='codex' size={14} />
                  <span>Codex</span>
                </TabsTrigger>
              </TabsList>
              <TabsContent value='claude-code'>
                {renderGuideTab('claude-code')}
              </TabsContent>
              <TabsContent value='codex'>{renderGuideTab('codex')}</TabsContent>
            </Tabs>

            <div className='flex flex-wrap items-center gap-2 pt-2'>
              <Button
                size='sm'
                variant='outline'
                render={
                  <a
                    href={SETUP_GUIDE_URL}
                    target='_blank'
                    rel='noopener noreferrer'
                  />
                }
              >
                <span>{t('academicSkills.guide.fullSetupGuide')}</span>
                <ExternalLink className='size-3.5' aria-hidden='true' />
              </Button>
              <Button size='sm' render={<Link to='/sign-in' />}>
                <span>{t('academicSkills.guide.startNow')}</span>
                <ArrowRight className='size-3.5' aria-hidden='true' />
              </Button>
            </div>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  )
}
