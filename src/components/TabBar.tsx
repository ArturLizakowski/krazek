import { NavLink } from 'react-router'
import { useT } from '../state/i18n'
import { BarcodeIcon, GearIcon, HeartIcon, RecordIcon } from './icons'

const TABS = [
  { to: '/scan', key: 'tabs.scan', Icon: BarcodeIcon },
  { to: '/collection', key: 'tabs.collection', Icon: RecordIcon },
  { to: '/wishlist', key: 'tabs.wishlist', Icon: HeartIcon },
  { to: '/settings', key: 'tabs.settings', Icon: GearIcon },
] as const

export function TabBar() {
  const { t } = useT()
  return (
    <nav
      aria-label={t('nav.label')}
      className="shrink-0 border-t border-border bg-surface/95 backdrop-blur-md"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto grid max-w-3xl grid-cols-4" style={{ height: 'var(--tabbar-height)' }}>
        {TABS.map(({ to, key, Icon }) => (
          <li key={to} className="flex">
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
                  isActive ? 'text-accent' : 'text-muted hover:text-text'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={26} strokeWidth={isActive ? 2.3 : 1.9} />
                  <span>{t(key)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
