import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ko from '../locales/ko.json'
import { SETUP_GUIDE_ITEMS, guideKey } from '../lib/projectSetupGuide'
import ProjectSetupGuidePage from './ProjectSetupGuidePage'

const { askAssistant, roles } = vi.hoisted(() => ({
  askAssistant: vi.fn(),
  roles: {
    system: 'admin' as string,
    project: 'admin' as string | null,
    loading: false
  }
}))

function koText(key: string): string {
  const v = key
    .split('.')
    .reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], ko)
  return typeof v === 'string' ? v : key
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: koText, i18n: { language: 'ko' } })
}))
vi.mock('../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: { uid: 'u1', systemRole: roles.system } })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: { id: 'p1' }, loading: roles.loading })
}))
vi.mock('../hooks/useProjectRole', () => ({
  effectiveSystemRole: (u: { systemRole?: string } | null) => u?.systemRole ?? null,
  useProjectRole: () => roles.project
}))
vi.mock('../contexts/ChatContext', () => ({
  useChatContext: () => ({ askAssistant })
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/settings/guide']}>
      <Routes>
        <Route path="/settings/guide" element={<ProjectSetupGuidePage />} />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('ProjectSetupGuidePage', () => {
  beforeEach(() => {
    askAssistant.mockClear()
    roles.system = 'admin'
    roles.project = 'admin'
    roles.loading = false
  })

  it('lists the 10 setup items with their ko titles in order', () => {
    renderPage()
    const items = within(screen.getByRole('list', { name: ko.setupGuide.title })).getAllByRole(
      'listitem'
    )
    expect(items).toHaveLength(11)
    SETUP_GUIDE_ITEMS.forEach((item, i) => {
      expect(
        within(items[i]).getByRole('heading', { name: koText(guideKey(item.id, 'title')) })
      ).toBeInTheDocument()
    })
  })

  it('links each item to the page where it is set', () => {
    renderPage()
    const links = screen.getAllByRole('link', { name: ko.setupGuide.goToSetting })
    expect(links.map((a) => a.getAttribute('href'))).toEqual(SETUP_GUIDE_ITEMS.map((i) => i.to))
  })

  it('asks the assistant the item question', () => {
    renderPage()
    const items = screen.getAllByRole('listitem')
    const docIndex = SETUP_GUIDE_ITEMS.findIndex((i) => i.id === 'documentNo')
    fireEvent.click(within(items[docIndex]).getByRole('button', { name: ko.setupGuide.askAi }))
    expect(askAssistant).toHaveBeenCalledTimes(1)
    expect(askAssistant).toHaveBeenCalledWith(ko.setupGuide.items.documentNo.ask)
  })

  it('redirects a non-admin project member home', () => {
    roles.project = 'user'
    renderPage()
    expect(screen.getByText('home')).toBeInTheDocument()
    expect(screen.queryByText(ko.setupGuide.title)).not.toBeInTheDocument()
  })

  it('lets a conference admin on a member account in', () => {
    roles.system = 'member'
    renderPage()
    expect(screen.queryByText('home')).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: ko.setupGuide.title })).toBeInTheDocument()
  })

  it('waits for projects before judging the project role', () => {
    roles.loading = true
    roles.project = null
    renderPage()
    expect(screen.queryByText('home')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: ko.setupGuide.title })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: ko.setupGuide.title })).not.toBeInTheDocument()
  })
})
