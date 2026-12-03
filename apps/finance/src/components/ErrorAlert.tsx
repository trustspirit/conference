import { useTranslation } from 'react-i18next'
import { Banner } from 'trust-ui-react'

interface Props {
  errors: string[]
  title?: string
}

export default function ErrorAlert({ errors, title }: Props) {
  const { t } = useTranslation()
  if (errors.length === 0) return null

  const single = !title && errors.length === 1
  return (
    <Banner
      role="alert"
      status="danger"
      className="mb-6"
      title={single ? errors[0] : (title ?? t('form.checkErrors'))}
      description={
        single ? undefined : (
          <ul className="list-inside list-disc space-y-1">
            {errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        )
      }
    />
  )
}
