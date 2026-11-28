import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState } from '../components/StateViews'
import { BarcodeIcon } from '../components/icons'
import { useT } from '../state/i18n'

export function ScanPage() {
  const { t } = useT()
  return (
    <>
      <ScreenHeader title={t('scan.title')} large />
      <EmptyState icon={<BarcodeIcon size={48} />} title={t('scan.mode.barcode')} body={t('scan.hint')} />
    </>
  )
}
