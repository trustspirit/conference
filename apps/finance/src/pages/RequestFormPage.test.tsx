import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import ko from '../locales/ko.json'
import RequestFormPage from './RequestFormPage'

function koText(key: string, vars?: Record<string, unknown>): string {
  const v = key
    .split('.')
    .reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], ko)
  if (typeof v !== 'string') return key
  return v.replace(/\{\{(\w+)\}\}/g, (_, name) => String(vars?.[name] ?? ''))
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: koText, i18n: { language: 'ko' } })
}))
vi.mock('../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div>
      <Link to="/">home</Link>
      {children}
    </div>
  )
}))
vi.mock('@conference/firebase', () => ({ db: {}, functions: {}, storage: {} }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { uid: 'u1' }, appUser: { uid: 'u1' }, updateAppUser: vi.fn() })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: { id: 'p1' } })
}))
vi.mock('../hooks/useProjectRole', () => ({ useProjectRole: () => 'user' }))
vi.mock('../hooks/queries/useRequests', () => ({
  useMyRequests: () => ({ data: [] }),
  useCreateRequests: () => ({})
}))
vi.mock('../hooks/queries/useCloudFunctions', () => ({ useUploadReceipts: () => ({}) }))
vi.mock('../components/requestForm/submitRequest', () => ({}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: vi.fn() })
}))

describe('RequestFormPage', () => {
  it('keeps the draft when the user leaves through the dialog', () => {
    const draft = JSON.stringify({ comments: 'taxi', items: [], savedAt: '' })
    sessionStorage.setItem('request-form-draft:p1', draft)
    const router = createMemoryRouter(
      [
        { path: '/', element: <p>home page</p> },
        { path: '/request/new', element: <RequestFormPage /> }
      ],
      { initialEntries: ['/request/new'] }
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )

    fireEvent.click(screen.getByRole('link', { name: 'home' }))
    fireEvent.click(screen.getByRole('button', { name: ko.form.leavePage }))

    expect(screen.getByText('home page')).toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem('request-form-draft:p1')!).comments).toBe('taxi')
  })
})
