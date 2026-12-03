import { forwardRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Banner } from 'trust-ui-react'
import type { FieldError } from './requestFormModel'

const FormErrorSummary = forwardRef<HTMLDivElement, { errors: FieldError[] }>(
  function FormErrorSummary({ errors }, ref) {
    const { t } = useTranslation()
    if (errors.length === 0) return null
    return (
      <Banner
        ref={ref}
        tabIndex={-1}
        status="danger"
        role="alert"
        className="mb-6"
        title={t('form.checkErrors')}
        description={
          <ul className="list-inside list-disc space-y-0.5">
            {errors.map((e, i) => (
              <li key={i}>{e.message}</li>
            ))}
          </ul>
        }
      />
    )
  }
)

export default FormErrorSummary
