import { useTranslation } from 'react-i18next'
import FinanceTable from '../table/FinanceTable'
import { UNIQUE_BUDGET_CODES } from '../../constants/budgetCodes'
import type { OpsBudgetCategory } from '../../types'
import { krw } from './moneyFormat'

export default function OpsBudgetCodeReconcile({
  categories
}: {
  categories: OpsBudgetCategory[]
}) {
  const { t } = useTranslation()
  return (
    <div className="mt-4 border-t border-finance-border pt-4">
      <h4 className="mb-2 text-xs font-semibold text-finance-primary">
        {t('dashboard.opsBudget.codeReconcile')}
      </h4>
      <FinanceTable variant="embedded">
        <FinanceTable.Head>
          <tr>
            <FinanceTable.Th size="compact">
              {t('dashboard.opsBudget.colBudgetCode')}
            </FinanceTable.Th>
            <FinanceTable.Th size="compact" align="right">
              {t('dashboard.opsBudget.opsAllocated')}
            </FinanceTable.Th>
          </tr>
        </FinanceTable.Head>
        <FinanceTable.Body>
          {UNIQUE_BUDGET_CODES.map((code) => {
            const allocated = categories
              .filter((c) => c.budgetCode === code)
              .reduce((s, c) => s + c.allocatedKrw, 0)
            return (
              <FinanceTable.Row key={code} hover={false}>
                <FinanceTable.Td size="compact">
                  <span className="font-mono">{code}</span> — {t(`budgetCode.${code}`)}
                </FinanceTable.Td>
                <FinanceTable.Td size="compact" align="right" className="tabular-nums">
                  {allocated ? krw(allocated) : '-'}
                </FinanceTable.Td>
              </FinanceTable.Row>
            )
          })}
        </FinanceTable.Body>
      </FinanceTable>
    </div>
  )
}
