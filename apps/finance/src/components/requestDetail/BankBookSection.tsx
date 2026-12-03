import { useTranslation } from 'react-i18next'
import BankBookPreview from '../BankBookPreview'

export default function BankBookSection({ url }: { url: string }) {
  const { t } = useTranslation()
  return (
    <div className="mb-6">
      <h3 className="mb-3 text-sm font-medium text-finance-primary">{t('field.bankBook')}</h3>
      <div className="inline-block max-w-full overflow-hidden rounded-lg border border-finance-border">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block h-48 w-64 max-w-full"
        >
          <BankBookPreview
            url={url}
            alt={t('field.bankBook')}
            maxHeight="max-h-48"
            className="h-full w-full bg-finance-surface object-contain"
          />
        </a>
        <div className="border-t border-finance-border bg-finance-surface px-3 py-2">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-finance-primary hover:underline"
          >
            {t('settings.bankBookViewDrive')}
          </a>
        </div>
      </div>
    </div>
  )
}
