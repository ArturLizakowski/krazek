/** iPhone/iPad, including iPadOS which reports itself as a Mac with touch. */
export function isIOS(nav: Navigator = navigator): boolean {
  const ua = nav.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && nav.maxTouchPoints > 1)
}

export function isAndroid(nav: Navigator = navigator): boolean {
  return /Android/i.test(nav.userAgent)
}

/** Running as an installed app (home screen / standalone window). */
export function isStandalone(win: Window = window): boolean {
  const iosStandalone = (win.navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || (win.matchMedia?.('(display-mode: standalone)').matches ?? false)
}

export function vibrate(pattern: number | number[] = 40): void {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // Not supported (e.g. iOS Safari).
  }
}
