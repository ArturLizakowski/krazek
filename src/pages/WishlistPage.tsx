import { useLiveQuery } from 'dexie-react-hooks'
import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState, LoadingState } from '../components/StateViews'
import { HeartIcon } from '../components/icons'
import { db } from '../db/db'
import { useT } from '../state/i18n'

export function WishlistPage() {
  const { t } = useT()
  const count = useLiveQuery(() => db.wishlist.count())
  return (
    <>
      <ScreenHeader title={t('wishlist.title')} large />
      {count === undefined ? (
        <LoadingState />
      ) : count === 0 ? (
        <EmptyState icon={<HeartIcon size={48} />} title={t('wishlist.empty.title')} body={t('wishlist.empty.body')} />
      ) : null}
    </>
  )
}
