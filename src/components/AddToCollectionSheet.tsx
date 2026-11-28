import { useNavigate } from 'react-router'
import { requestPersistentStorage } from '../db/db'
import { addToCollection } from '../db/repo'
import type { ItemSource, ReleaseRecord } from '../db/types'
import { useT } from '../state/i18n'
import { useToast } from '../state/toast'
import { ItemForm } from './ItemForm'
import { Sheet } from './Sheet'

export function AddToCollectionSheet({
  release,
  source,
  open,
  onClose,
}: {
  release: ReleaseRecord
  source: ItemSource
  open: boolean
  onClose: () => void
}) {
  const { t } = useT()
  const toast = useToast()
  const navigate = useNavigate()

  return (
    <Sheet open={open} onClose={onClose} title={t('item.form.add')}>
      <p className="mb-4 text-sm text-muted">
        {release.artist} – {release.title}
      </p>
      <ItemForm
        submitLabel={t('release.addToCollection')}
        onCancel={onClose}
        onSubmit={async (input) => {
          const item = await addToCollection(release, input, source)
          void requestPersistentStorage()
          onClose()
          toast.show(t('release.added'), {
            action: { label: t('item.title'), onClick: () => void navigate(`/collection/${item.id}`) },
          })
        }}
      />
    </Sheet>
  )
}
