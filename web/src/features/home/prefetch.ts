type Network = {
  saveData?: boolean
  effectiveType?: string
  downlink?: number
  rtt?: number
}

export function canPrefetch(connection?: Network): boolean {
  return Boolean(
    connection &&
    !connection.saveData &&
    connection.effectiveType === '4g' &&
    (connection.downlink ?? 0) >= 5 &&
    (connection.rtt ?? Infinity) <= 150
  )
}

export function installHomePrefetch(
  assets: string[],
  routes: Record<string, string[]>
) {
  const connection = (navigator as Navigator & { connection?: Network })
    .connection
  if (!window.requestIdleCallback || !canPrefetch(connection)) return () => {}
  let timer = 0
  let idle = 0
  let link: HTMLAnchorElement | null = null
  const cancel = () => {
    clearTimeout(timer)
    if (idle) window.cancelIdleCallback(idle)
    link = null
  }
  const stop = () => {
    cancel()
    document.removeEventListener('pointerover', enter)
    document.removeEventListener('focusin', enter)
    document.removeEventListener('pointerout', leave)
    document.removeEventListener('focusout', leave)
    document.removeEventListener('visibilitychange', cancel)
  }
  const leave = (event: FocusEvent | PointerEvent) => {
    if (
      link &&
      event.target instanceof Node &&
      link.contains(event.target) &&
      !(
        event.relatedTarget instanceof Node &&
        link.contains(event.relatedTarget)
      )
    ) {
      cancel()
    }
  }
  const enter = (event: FocusEvent | PointerEvent) => {
    if (
      !(event.target instanceof Element) ||
      ('pointerType' in event && event.pointerType !== 'mouse')
    ) {
      return
    }
    const target = event.target.closest('a')
    if (
      !target ||
      link === target ||
      target.origin !== location.origin ||
      target.target ||
      target.hasAttribute('download') ||
      !Object.hasOwn(routes, target.pathname)
    ) {
      return
    }
    cancel()
    link = target
    timer = window.setTimeout(() => {
      idle = window.requestIdleCallback(() => {
        if (
          target !== link ||
          !Object.hasOwn(routes, target.pathname) ||
          target.origin !== location.origin ||
          !target.isConnected ||
          document.visibilityState !== 'visible' ||
          !canPrefetch(connection)
        ) {
          return
        }
        // Fetch only immutable assets for the selected route and its application entry. Never visit
        // a page, execute its scripts or call a business API speculatively.
        for (const href of new Set([...routes[target.pathname], ...assets])) {
          const hint = document.createElement('link')
          hint.rel = 'prefetch'
          hint.href = href
          hint.as = href.endsWith('.css') ? 'style' : 'script'
          hint.fetchPriority = 'low'
          document.head.append(hint)
        }
        stop()
      })
    }, 250)
  }
  document.addEventListener('pointerover', enter)
  document.addEventListener('focusin', enter)
  document.addEventListener('pointerout', leave)
  document.addEventListener('focusout', leave)
  document.addEventListener('visibilitychange', cancel)
  return stop
}
