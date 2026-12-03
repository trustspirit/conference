import { useTranslation } from 'react-i18next'
import BankBookPreview from '../BankBookPreview'
import type { AppUser } from '../../types'

export default function MemberBankInfo({
  user
}: {
  user: Pick<AppUser, 'bankName' | 'bankAccount' | 'bankBookUrl' | 'bankBookDriveUrl'>
}) {
  const { t } = useTranslation()
  const bankBookUrl = user.bankBookUrl || user.bankBookDriveUrl
  return (
    <div className="space-y-2">
      <div>
        <p className="text-xs font-medium text-finance-muted">{t('field.bankAndAccount')}</p>
        <p className="text-sm text-finance-text">
          {user.bankName ? `${user.bankName} ${user.bankAccount}` : '-'}
        </p>
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-finance-muted">{t('field.bankBook')}</p>
        {bankBookUrl ? (
          <a href={bankBookUrl} target="_blank" rel="noopener noreferrer">
            <BankBookPreview
              url={bankBookUrl}
              alt={t('field.bankBook')}
              maxHeight="max-h-40"
              className="w-full rounded border border-finance-border bg-finance-surface object-contain"
            />
          </a>
        ) : (
          <p className="text-xs text-finance-muted">{t('settings.bankBookRequiredHint')}</p>
        )}
      </div>
    </div>
  )
}
