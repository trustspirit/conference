import { Component, ReactNode } from 'react'
import i18n from 'i18next'
import { Button } from 'trust-ui-react'

interface Props {
  children: ReactNode
  fallback?: (error: Error, reset: () => void) => ReactNode
}

interface State {
  error: Error | null
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('[ErrorBoundary]', error, info)
  }

  reset = () => {
    this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    if (this.props.fallback) return this.props.fallback(error, this.reset)

    const t = i18n.t.bind(i18n)
    return (
      <div className="finance-app-bg flex min-h-screen items-center justify-center p-4">
        <div role="alert" className="finance-panel w-full max-w-md rounded-lg p-6">
          <h1 className="mb-2 text-lg font-semibold text-finance-text">
            {t('common.errorBoundaryTitle')}
          </h1>
          <p className="mb-4 text-sm text-finance-muted">{t('common.errorBoundaryDescription')}</p>
          {import.meta.env.DEV && (
            <pre className="mb-4 max-h-40 overflow-auto rounded bg-finance-danger-bg p-3 text-left text-xs text-finance-danger">
              {error.message}
            </pre>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => window.location.assign('/')}>
              {t('common.goHome')}
            </Button>
            <Button variant="primary" size="sm" onClick={() => window.location.reload()}>
              {t('common.reload')}
            </Button>
          </div>
        </div>
      </div>
    )
  }
}
