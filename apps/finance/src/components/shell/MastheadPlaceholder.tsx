import { useTranslation } from 'react-i18next'
import { MASTHEAD_BAR, MASTHEAD_ROW, MASTHEAD_TITLE } from './masthead'

/** Layout's masthead with only the title, for screens shown before Layout. */
export default function MastheadPlaceholder() {
  const { t } = useTranslation()
  return (
    <div className={MASTHEAD_BAR}>
      <div className={MASTHEAD_ROW}>
        <span className={MASTHEAD_TITLE}>{t('app.title')}</span>
      </div>
    </div>
  )
}
