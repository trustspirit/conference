import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import DecisionBar from './DecisionBar'

afterEach(() => vi.restoreAllMocks())

describe('DecisionBar', () => {
  it('hides on phones while a text field has focus on a touch device', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query === '(pointer: coarse)',
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {}
        }) as unknown as MediaQueryList
    )
    render(
      <>
        <input aria-label="memo" />
        <input type="checkbox" aria-label="pick" />
        <DecisionBar>
          <button type="button">confirm</button>
        </DecisionBar>
      </>
    )
    const bar = screen.getByText('confirm').parentElement!.parentElement!
    expect(bar).not.toHaveClass('max-sm:hidden')
    fireEvent.focusIn(screen.getByLabelText('memo'))
    expect(bar).toHaveClass('max-sm:hidden')
    fireEvent.focusOut(screen.getByLabelText('memo'), {
      relatedTarget: screen.getByLabelText('pick')
    })
    expect(bar).not.toHaveClass('max-sm:hidden')
  })
})
