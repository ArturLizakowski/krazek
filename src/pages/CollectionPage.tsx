import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState, LoadingState } from '../components/StateViews'
import { RecordIcon } from '../components/icons'
import { db } from '../db/db'
import { useT } from '../state/i18n'

export function CollectionPage() {
  const { t, tp } = useT()
  const count = useLiveQuery(() => db.collection.count())

  return (
    <>
      <ScreenHeader
        title={t('collection.title')}
        subtitle={count !== undefined ? tp('collection.count', count) : undefined}
        large
      />
      {count === undefined ? (
        <LoadingState />
      ) : count === 0 ? (
        <EmptyState
          icon={<RecordIcon size={48} />}
          title={t('collection.empty.title')}
          body={t('collection.empty.body')}
          actions={
            <Link to="/scan" className="btn-primary">
              {t('collection.empty.scan')}
            </Link>
          }
        />
      ) : null}
    </>
  )
}
