import { useEffect, useSyncExternalStore } from 'react'
import type { ThemeSetting } from '../db/settings'

const DARK_QUERY = '(prefers-color-scheme: dark)'
export const THEME_COLORS = { light: '#f6f1ea', dark: '#121010' } as const

function subscribe(callback: () => void) {
  const mql = window.matchMedia?.(DARK_QUERY)
  mql?.addEventListener('change', callback)
  return () => mql?.removeEventListener('change', callback)
}

export function useSystemPrefersDark(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(DARK_QUERY).matches ?? false,
    () => false,
  )
}

/** Applies the theme: `dark` class on <html>, color-scheme and the status-bar colour. */
export function useApplyTheme(theme: ThemeSetting): void {
  const systemDark = useSystemPrefersDark()
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
    const color = dark ? THEME_COLORS.dark : THEME_COLORS.light
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', color))
  }, [dark])
}
