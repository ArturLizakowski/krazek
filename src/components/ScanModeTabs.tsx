import { NavLink } from 'react-router'
import { useT } from '../state/i18n'
import { DemoNotice } from './DemoNotice'
import { BarcodeIcon, CameraIcon, SearchIcon } from './icons'

const MODES = [
  { to: '/scan', end: true, key: 'scan.mode.barcode', Icon: BarcodeIcon },
  { to: '/scan/cover', end: false, key: 'scan.mode.cover', Icon: CameraIcon },
  { to: '/search', end: false, key: 'scan.mode.search', Icon: SearchIcon },
] as const

/** Segmented switch between the three ways to find a release (+ the demo-mode notice). */
export function ScanModeTabs() {
  const { t } = useT()
  return (
    <>
      <nav aria-label={t('scan.mode.label')} className="mx-auto max-w-3xl px-4 pt-3">
        <ul className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">
          {MODES.map(({ to, end, key, Icon }) => (
            <li key={to} className="flex">
              <NavLink
                to={to}
                end={end}
                replace
                className={({ isActive }) =>
                  `flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition-colors ${
                    isActive ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text'
                  }`
                }
              >
                <Icon size={18} />
                <span className="truncate">{t(key)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <DemoNotice />
    </>
  )
}
