import { ScreenHeader } from '../components/ScreenHeader'
import type { MessageKey } from '../i18n/translate'
import { useT } from '../state/i18n'

const PARAGRAPHS: MessageKey[] = ['privacy.p1', 'privacy.p2', 'privacy.p3', 'privacy.p4', 'privacy.p5', 'privacy.p6']

export function PrivacyPage() {
  const { t } = useT()
  return (
    <>
      <ScreenHeader title={t('privacy.title')} back backTo="/settings" />
      <article className="mx-auto max-w-3xl space-y-4 p-4 pb-10 leading-relaxed">
        <p className="text-sm text-muted">{t('privacy.updated')}</p>
        {PARAGRAPHS.map((key) => (
          <p key={key}>{t(key)}</p>
        ))}
        <p className="border-t border-border pt-4 text-sm text-muted">{t('settings.attribution')}</p>
      </article>
    </>
  )
}
