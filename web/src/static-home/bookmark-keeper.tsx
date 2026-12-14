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
  Bookmark02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Download04Icon,
  SmartPhone01Icon,
  SparklesIcon,
  StarIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

import logo from '@/assets/brand/beiapi.svg'
import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import './bookmark.css'

const STORAGE_KEY = 'xiaobei:bookmark:v1'
const BOOKMARK_URL = 'https://xiaobeiapi.com/'
const BOOKMARK_TITLE = '小北科研API · 科研 AI 入口'

type BookmarkMethod = 'shortcut' | 'drag' | 'desktop' | 'manual'

interface PersistedState {
  saved: boolean
  nudgeDismissed: boolean
}

interface EnvInfo {
  isMac: boolean
  isIOS: boolean
  isAndroid: boolean
  isWeChat: boolean
  isMobile: boolean
  shortcutModifier: '⌘' | 'Ctrl'
  shortcutLabel: string
}

interface BookmarkContextValue {
  saved: boolean
  open: boolean
  setOpen: (open: boolean) => void
  nudgeVisible: boolean
  openFromNudge: () => void
  dismissNudge: () => void
  env: EnvInfo
  markSaved: (method: BookmarkMethod) => void
}

const BookmarkContext = createContext<BookmarkContextValue | null>(null)

function detectEnv(): EnvInfo {
  if (typeof navigator === 'undefined') {
    return {
      isMac: false,
      isIOS: false,
      isAndroid: false,
      isWeChat: false,
      isMobile: false,
      shortcutModifier: 'Ctrl',
      shortcutLabel: 'Ctrl + D',
    }
  }
  const ua = navigator.userAgent || ''
  const platform = navigator.platform || ''
  const isWeChat = /MicroMessenger/i.test(ua)
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isAndroid = /Android/i.test(ua)
  const isMobile = isIOS || isAndroid || /Mobile/i.test(ua)
  const isMac = !isIOS && (/Mac/i.test(platform) || /Macintosh/i.test(ua))
  const shortcutModifier: '⌘' | 'Ctrl' = isMac ? '⌘' : 'Ctrl'

  return {
    isMac,
    isIOS,
    isAndroid,
    isWeChat,
    isMobile,
    shortcutModifier,
    shortcutLabel: `${shortcutModifier} + D`,
  }
}

function readPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { saved: false, nudgeDismissed: false }
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return {
      saved: Boolean(parsed.saved),
      nudgeDismissed: Boolean(parsed.nudgeDismissed),
    }
  } catch {
    return { saved: false, nudgeDismissed: false }
  }
}

function writePersistedState(state: PersistedState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

function triggerDesktopShortcutDownload(isMac: boolean) {
  const filename = isMac ? '小北科研API.webloc' : '小北科研API.url'
  const content = isMac
    ? [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
        '<plist version="1.0">',
        '<dict>',
        '  <key>URL</key>',
        `  <string>${BOOKMARK_URL}</string>`,
        '</dict>',
        '</plist>',
        '',
      ].join('\n')
    : `[InternetShortcut]\r\nURL=${BOOKMARK_URL}\r\n`

  const blob = new Blob([content], {
    type: isMac ? 'application/x-plist' : 'application/internet-shortcut',
  })
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
}

const confettiPalette = [
  '#f59e0b',
  '#fbbf24',
  '#10b981',
  '#3b82f6',
  '#ec4899',
  '#8b5cf6',
]

const confettiPieces = Array.from({ length: 24 }, (_, idx) => {
  const angle = (Math.PI * 2 * idx) / 24 + (idx % 3) * 0.08
  const distance = 90 + (idx % 5) * 36
  return {
    id: idx,
    tx: `${Math.round(Math.cos(angle) * distance)}px`,
    ty: `${Math.round(Math.sin(angle) * distance + 40)}px`,
    rot: `${(idx % 2 === 0 ? 1 : -1) * (180 + idx * 17)}deg`,
    color: confettiPalette[idx % confettiPalette.length],
    delay: `${(idx % 4) * 25}ms`,
  }
})

const celebrationMessages: Record<BookmarkMethod, string> = {
  shortcut: '捕捉到收藏快捷键！已锁入书签，下次不迷路 ✨',
  drag: '拖拽收藏成功！以后点一下书签栏就能直达小北 ✨',
  desktop: '桌面快捷方式已下载！双击图标随时直达 xiaobeiapi.com ✨',
  manual: '已标记为收藏，欢迎常回小北科研API ✨',
}

export function BookmarkProvider({ children }: { children: ReactNode }) {
  const env = useMemo(() => detectEnv(), [])
  // Match the public HTML on first render, then restore this browser's choice.
  const [saved, setSaved] = useState(false)
  const [nudgeDismissed, setNudgeDismissed] = useState(false)
  useEffect(() => {
    const stored = readPersistedState()
    setSaved(stored.saved)
    setNudgeDismissed(stored.nudgeDismissed)
  }, [])
  const [nudgeVisible, setNudgeVisible] = useState(false)
  const [open, setOpen] = useState(false)
  const [burstKey, setBurstKey] = useState(0)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const markSaved = useCallback((method: BookmarkMethod) => {
    setSaved(true)
    setNudgeDismissed(true)
    setNudgeVisible(false)
    writePersistedState({ saved: true, nudgeDismissed: true })
    setBurstKey((prev) => prev + 1)
    setToastMessage(celebrationMessages[method])
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null)
    }, 3600)
  }, [])

  const dismissNudge = useCallback(() => {
    setNudgeVisible(false)
    setNudgeDismissed(true)
    writePersistedState({ saved, nudgeDismissed: true })
  }, [saved])

  // Reveal the gentle first-visit nudge after 1.6s when not yet saved/dismissed.
  useEffect(() => {
    if (saved || nudgeDismissed) return
    const timer = window.setTimeout(() => setNudgeVisible(true), 1600)
    return () => window.clearTimeout(timer)
  }, [saved, nudgeDismissed])

  // Listen for native Cmd+D / Ctrl+D without preventing the browser's own bookmark popup.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const pressedModifier = env.isMac ? event.metaKey : event.ctrlKey
      if (
        pressedModifier &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'd'
      ) {
        markSaved('shortcut')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [env.isMac, markSaved])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const openFromNudge = useCallback(() => {
    setNudgeVisible(false)
    setOpen(true)
  }, [])

  const value = useMemo(
    () => ({
      saved,
      open,
      setOpen,
      nudgeVisible,
      openFromNudge,
      dismissNudge,
      env,
      markSaved,
    }),
    [saved, open, nudgeVisible, openFromNudge, dismissNudge, env, markSaved]
  )

  return (
    <BookmarkContext.Provider value={value}>
      {children}
      <BookmarkDialog />
      {toastMessage ? (
        <div className='xb-celebration-toast' role='status' aria-live='polite'>
          <HugeiconsIcon
            icon={SparklesIcon}
            aria-hidden='true'
            className='size-4 shrink-0'
          />
          <span>{toastMessage}</span>
        </div>
      ) : null}
      {burstKey > 0 ? (
        <div key={burstKey} className='xb-confetti-layer' aria-hidden='true'>
          {confettiPieces.map((piece) => (
            <span
              key={piece.id}
              className='xb-confetti-piece'
              style={
                {
                  '--tx': piece.tx,
                  '--ty': piece.ty,
                  '--rot': piece.rot,
                  backgroundColor: piece.color,
                  animationDelay: piece.delay,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ) : null}
    </BookmarkContext.Provider>
  )
}

export function BookmarkNavButton() {
  const ctx = useContext(BookmarkContext)
  if (!ctx) return null
  const {
    saved,
    open,
    setOpen,
    nudgeVisible,
    openFromNudge,
    dismissNudge,
    env,
  } = ctx

  return (
    <div className='xb-bookmark-anchor'>
      <button
        type='button'
        onClick={() => setOpen(true)}
        aria-haspopup='dialog'
        aria-expanded={open}
        className={cn(
          'xb-bookmark-btn',
          saved ? 'xb-bookmark-btn--saved' : 'xb-bookmark-btn--unsaved'
        )}
        title={saved ? '已收藏小北科研API，点击查看快捷方式' : '一键收藏防走失'}
      >
        {saved ? (
          <>
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              aria-hidden='true'
              className='size-3.5 shrink-0'
            />
            <span>已收藏</span>
          </>
        ) : (
          <>
            <span className='xb-bookmark-star' aria-hidden='true'>
              <HugeiconsIcon icon={StarIcon} className='size-3.5' />
            </span>
            <span className='sm:hidden'>收藏</span>
            <span className='hidden sm:inline'>收藏防走失</span>
          </>
        )}
      </button>
      {nudgeVisible && !open && !saved ? (
        <BookmarkNudge
          env={env}
          onOpenGuide={openFromNudge}
          onDismiss={dismissNudge}
        />
      ) : null}
    </div>
  )
}

function BookmarkNudge({
  env,
  onOpenGuide,
  onDismiss,
}: {
  env: EnvInfo
  onOpenGuide: () => void
  onDismiss: () => void
}) {
  return (
    <aside className='xb-nudge-wrap' aria-label='收藏防走失提示'>
      <div className='xb-nudge-card'>
        <span className='xb-nudge-caret' aria-hidden='true' />
        <div className='flex items-start gap-2.5'>
          <div className='flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500'>
            <HugeiconsIcon icon={Bookmark02Icon} className='size-4' />
          </div>
          <div className='min-w-0 flex-1'>
            <p className='text-foreground text-xs font-semibold'>
              科研网址防走失 · 1 秒存书签
            </p>
            <p className='text-muted-foreground mt-1 text-[11px] leading-relaxed'>
              {env.isMobile ? (
                '把 xiaobeiapi.com 加到收藏夹或主屏幕，随时直达。'
              ) : (
                <>
                  按{' '}
                  <span className='xb-keycap-mini text-foreground'>
                    {env.shortcutModifier}
                  </span>{' '}
                  + <span className='xb-keycap-mini text-foreground'>D</span>
                  ，或点下方拖进书签栏
                </>
              )}
            </p>
            <div className='mt-2.5 flex items-center gap-2'>
              <Button
                type='button'
                size='xs'
                className='h-7 rounded-lg px-2.5 text-[11px] font-medium'
                onClick={onOpenGuide}
              >
                打开一键收藏
              </Button>
              <button
                type='button'
                onClick={onDismiss}
                className='text-muted-foreground hover:text-foreground text-[11px] transition-colors'
              >
                下次再说
              </button>
            </div>
          </div>
          <button
            type='button'
            onClick={onDismiss}
            aria-label='关闭收藏提示'
            className='text-muted-foreground hover:bg-muted hover:text-foreground -mt-0.5 -mr-0.5 rounded-md p-1 transition-colors'
          >
            <HugeiconsIcon icon={Cancel01Icon} className='size-3.5' />
          </button>
        </div>
      </div>
    </aside>
  )
}

function MobileBookmarkGuide({ env }: { env: EnvInfo }) {
  let heading = '手机浏览器收藏指引'
  let steps: ReactNode = (
    <ol className='text-muted-foreground list-decimal space-y-1.5 pl-4 text-xs leading-relaxed'>
      <li>
        点击浏览器右上角 <strong className='text-foreground'>⋮</strong>{' '}
        或底部菜单
      </li>
      <li>
        点击 <strong className='text-foreground'>⭐ 收藏</strong> 或{' '}
        <strong className='text-foreground'>添加到主屏幕</strong>
      </li>
    </ol>
  )

  if (env.isWeChat) {
    heading = '微信内收藏指引'
    steps = (
      <ol className='text-muted-foreground list-decimal space-y-1.5 pl-4 text-xs leading-relaxed'>
        <li>
          点击右上角 <strong className='text-foreground'>···</strong> 菜单
        </li>
        <li>
          选择 <strong className='text-foreground'>收藏</strong> 或{' '}
          <strong className='text-foreground'>浮窗</strong>，随时从微信找回
        </li>
        <li>也可选择「在默认浏览器中打开」后添加到主屏幕</li>
      </ol>
    )
  } else if (env.isIOS) {
    heading = 'iPhone / iPad 添加书签或桌面图标'
    steps = (
      <ol className='text-muted-foreground list-decimal space-y-1.5 pl-4 text-xs leading-relaxed'>
        <li>
          点击 Safari 底部的{' '}
          <strong className='text-foreground'>分享按钮</strong>
          （带向上箭头）
        </li>
        <li>
          向上滑选择 <strong className='text-foreground'>添加到主屏幕</strong>{' '}
          或 <strong className='text-foreground'>添加书签</strong>
        </li>
        <li>点击右上角「添加」，手机桌面就会出现小北图标</li>
      </ol>
    )
  }

  return (
    <div className='bg-muted/40 border-border space-y-3 rounded-2xl border p-4'>
      <div className='flex items-center gap-2 text-sm font-semibold'>
        <HugeiconsIcon
          icon={SmartPhone01Icon}
          className='text-primary size-4'
        />
        <span>{heading}</span>
      </div>
      {steps}
    </div>
  )
}

function BookmarkDialog() {
  const ctx = useContext(BookmarkContext)
  const [copied, setCopied] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const [dragging, setDragging] = useState(false)

  if (!ctx) return null
  const { saved, open, setOpen, env, markSaved } = ctx

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(BOOKMARK_URL)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = BOOKMARK_URL
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.append(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2200)
  }

  const handleDownloadShortcut = () => {
    triggerDesktopShortcutDownload(env.isMac)
    setDownloaded(true)
    markSaved('desktop')
    window.setTimeout(() => setDownloaded(false), 3200)
  }

  const handleDragEnd = (event: React.DragEvent<HTMLAnchorElement>) => {
    setDragging(false)
    // If the user dragged upward toward the browser toolbar/bookmarks bar, celebrate!
    if (event.clientY <= 120) {
      markSaved('drag')
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={
        <span className='inline-flex items-center gap-2'>
          <span className='inline-flex size-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500'>
            <HugeiconsIcon icon={StarIcon} className='size-4' />
          </span>
          <span>收藏小北科研API · 永久防走失</span>
        </span>
      }
      description='选一种你最顺手的方式把 xiaobeiapi.com 存起来，下次科研写作、改代码一键直达。'
      contentClassName='sm:max-w-lg'
      bodyClassName='space-y-4 px-1'
      footer={
        <>
          <span className='text-muted-foreground mr-auto text-xs'>
            {saved
              ? '已记录收藏状态 · 随时可再次打开'
              : '永久地址：xiaobeiapi.com'}
          </span>
          {!saved ? (
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => {
                markSaved('manual')
                setOpen(false)
              }}
            >
              我已收藏好了
            </Button>
          ) : null}
          <Button type='button' size='sm' onClick={() => setOpen(false)}>
            完成
          </Button>
        </>
      }
    >
      {env.isMobile ? (
        <MobileBookmarkGuide env={env} />
      ) : (
        <>
          {/* Method 1: Live keyboard shortcut */}
          <div className='xb-keycap-stage'>
            <div className='xb-keycap-row' aria-hidden='true'>
              <kbd className='xb-keycap'>{env.shortcutModifier}</kbd>
              <span className='text-muted-foreground text-sm font-bold'>+</span>
              <kbd className='xb-keycap xb-keycap--second'>D</kbd>
            </div>
            <div className='space-y-1 text-center'>
              <p className='text-foreground text-sm font-semibold'>
                方法一：直接按键盘{' '}
                <span className='text-amber-600 dark:text-amber-400'>
                  {env.shortcutLabel}
                </span>
              </p>
              <p className='text-muted-foreground text-xs'>
                现在试着按一下，浏览器会立刻弹出收藏框，按回车就搞定！
              </p>
            </div>
          </div>

          {/* Method 2: Drag directly to bookmarks bar */}
          <div className='xb-drag-zone'>
            <div className='flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300'>
              <span>方法二：按住下面胶囊，直接拖到顶部书签栏松手</span>
            </div>
            <a
              href={BOOKMARK_URL}
              draggable
              title={BOOKMARK_TITLE}
              onClick={(event) => {
                event.preventDefault()
                void handleCopyUrl()
              }}
              onDragStart={(event) => {
                setDragging(true)
                event.dataTransfer.setData('text/uri-list', BOOKMARK_URL)
                event.dataTransfer.setData('text/plain', BOOKMARK_URL)
              }}
              onDragEnd={handleDragEnd}
              className='xb-drag-pill'
            >
              <img src={logo} alt='' className='size-5 rounded-md' />
              <span>小北科研API</span>
              <span className='text-muted-foreground text-[11px] font-normal'>
                {dragging ? '↑ 拖到书签栏松手！' : '拖我到书签栏'}
              </span>
            </a>
          </div>
        </>
      )}

      {/* Method 3 & 4: One-click desktop shortcut + copy URL */}
      <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
        {!env.isMobile ? (
          <Button
            type='button'
            variant='outline'
            className='h-10 justify-start gap-2 rounded-xl px-3 text-xs font-medium'
            onClick={handleDownloadShortcut}
          >
            <HugeiconsIcon
              icon={downloaded ? Tick02Icon : Download04Icon}
              className={cn(
                'size-4 shrink-0',
                downloaded ? 'text-emerald-500' : 'text-primary'
              )}
            />
            <span className='truncate'>
              {downloaded
                ? '已下载桌面快捷方式'
                : `一键保存到桌面 (${env.isMac ? '.webloc' : '.url'})`}
            </span>
          </Button>
        ) : null}
        <Button
          type='button'
          variant='outline'
          className={cn(
            'h-10 justify-start gap-2 rounded-xl px-3 text-xs font-medium',
            env.isMobile && 'sm:col-span-2'
          )}
          onClick={() => void handleCopyUrl()}
        >
          <HugeiconsIcon
            icon={copied ? Tick02Icon : Copy01Icon}
            className={cn(
              'size-4 shrink-0',
              copied ? 'text-emerald-500' : 'text-primary'
            )}
          />
          <span className='truncate'>
            {copied
              ? '已复制 https://xiaobeiapi.com/'
              : '一键复制网址 xiaobeiapi.com'}
          </span>
        </Button>
      </div>
    </Dialog>
  )
}
