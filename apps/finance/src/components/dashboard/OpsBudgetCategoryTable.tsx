import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import type { OpsBudgetInclusion, Project } from '../../types'
import OpsBudgetRedistributeModal from './OpsBudgetRedistributeModal'
import OpsBudgetTotalEditor from './OpsBudgetTotalEditor'
import OpsBudgetCategoryCards from './OpsBudgetCategoryCards'
import OpsBudgetCategoryDesktopTable from './OpsBudgetCategoryDesktopTable'
import OpsBudgetCodeReconcile from './OpsBudgetCodeReconcile'
import { useOpsBudgetCategoryEditor } from './useOpsBudgetCategoryEditor'
import ConfirmActionDialog from '../settings/ConfirmActionDialog'

interface Props {
  project: Project
  inclusions: OpsBudgetInclusion[]
  currentUser: { uid: string; name: string; email: string }
  readOnly: boolean
}

/** Editing state lives here, so render it with `key={project.id}`. */
export default function OpsBudgetCategoryTable({
  project,
  inclusions,
  currentUser,
  readOnly
}: Props) {
  const { t } = useTranslation()
  const editor = useOpsBudgetCategoryEditor({ project, inclusions, currentUser, readOnly })
  const redistribute = editor.redistribute.state

  return (
    <>
      {redistribute && (
        <OpsBudgetRedistributeModal
          pool={redistribute.pool}
          deficit={redistribute.deficit}
          sourceLabel={redistribute.sourceLabel}
          totalKrw={
            redistribute.mode === 'reduce-total' ? redistribute.newTotal : redistribute.totalKrw
          }
          newSumBeforeRedistribute={redistribute.newSumBefore}
          applying={editor.isSaving}
          onApply={editor.redistribute.apply}
          onCancel={editor.redistribute.cancel}
        />
      )}

      <section className="finance-panel mt-6 rounded-lg p-4 sm:p-6">
        <OpsBudgetTotalEditor editor={editor} />

        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-finance-primary">
            {t('dashboard.opsBudget.categoriesTitle')}
          </h3>
          {!readOnly && (
            <Button
              variant="primary"
              size="sm"
              onClick={editor.add.start}
              disabled={editor.add.open}
            >
              {t('dashboard.opsBudget.addCategory')}
            </Button>
          )}
        </div>

        <div className="lg:hidden">
          <OpsBudgetCategoryCards editor={editor} />
        </div>
        <div className="hidden lg:block">
          <OpsBudgetCategoryDesktopTable editor={editor} />
        </div>

        <OpsBudgetCodeReconcile categories={editor.categories} />
      </section>
      <ConfirmActionDialog
        action={editor.confirmRemove.action}
        onClose={editor.confirmRemove.close}
      />
    </>
  )
}
