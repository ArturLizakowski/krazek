import { Link } from 'react-router'
import { EmptyState } from '../components/StateViews'
import { ScreenHeader } from '../components/ScreenHeader'
import { useT } from '../state/i18n'

export function NotFoundPage() {
  const { t } = useT()
  return (
    <>
      <ScreenHeader title={t('app.name')} back backTo="/collection" />
      <EmptyState
        title={t('error.notFound')}
        actions={
          <Link to="/collection" className="btn-primary">
            {t('tabs.collection')}
          </Link>
        }
      />
    </>
  )
}
