import { describe, it, expect } from 'vitest'
import { batchByBase64Length } from './receiptBatches'

const file = (name: string, size: number) => ({ name, data: 'x'.repeat(size) })
const names = (batches: { name: string }[][]) => batches.map((b) => b.map((f) => f.name))

describe('batchByBase64Length', () => {
  it('returns no batches for no files', () => {
    expect(batchByBase64Length([], 10)).toEqual([])
  })

  it('fills batches in order up to the limit', () => {
    const files = [file('a', 4), file('b', 6), file('c', 1), file('d', 9)]
    expect(names(batchByBase64Length(files, 10))).toEqual([
      ['a', 'b'],
      ['c', 'd']
    ])
  })

  it('sends a file larger than the limit alone', () => {
    const files = [file('a', 3), file('big', 15), file('b', 3)]
    expect(names(batchByBase64Length(files, 10))).toEqual([['a'], ['big'], ['b']])
  })
})
