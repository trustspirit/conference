import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import DecisionBar from './DecisionBar'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('DecisionBar', () => {
  it('hides on phones only while a text field has focus and the keyboard is open', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query === '(pointer: coarse)',
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {}
        }) as unknown as MediaQueryList
    )
    const viewport = new EventTarget() as EventTarget & { height: number }
    viewport.height = document.documentElement.clientHeight
    vi.stubGlobal('visualViewport', viewport)
    const resize = (height: number) =>
      act(() => {
        viewport.height = height
        viewport.dispatchEvent(new Event('resize'))
      })

    render(
      <>
        <input aria-label="memo" />
        <DecisionBar>
          <button type="button">confirm</button>
        </DecisionBar>
      </>
    )
    const bar = screen.getByText('confirm').parentElement!.parentElement!
    fireEvent.focusIn(screen.getByLabelText('memo'))
    expect(bar).not.toHaveClass('max-sm:hidden')
    resize(viewport.height - 300)
    expect(bar).toHaveClass('max-sm:hidden')
    resize(viewport.height + 300)
    expect(bar).not.toHaveClass('max-sm:hidden')
  })
})
