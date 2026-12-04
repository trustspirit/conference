import { useTranslation } from 'react-i18next'

/** Plain text button so it lines up flush with the text column (a ghost Button carries padding). */
export default function AskAiButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-sm font-medium text-finance-body underline-offset-[3px] hover:text-finance-primary hover:underline"
    >
      {t('usageGuide.askAi')}
    </button>
  )
}
