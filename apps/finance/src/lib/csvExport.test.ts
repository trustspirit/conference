import { describe, it, expect } from 'vitest'

import { escapeCsvField } from './csvExport'

describe('escapeCsvField', () => {
  it('leaves plain text and numbers untouched', () => {
    expect(escapeCsvField('회의 다과')).toBe('회의 다과')
    expect(escapeCsvField('15000')).toBe('15000')
    expect(escapeCsvField('-5000')).toBe('-5000')
    expect(escapeCsvField('+12.5')).toBe('+12.5')
  })

  it('quotes fields containing separators, quotes or line breaks', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"')
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""')
    expect(escapeCsvField('line1\nline2')).toBe('"line1\nline2"')
  })

  it('neutralises text a spreadsheet would run as a formula', () => {
    expect(escapeCsvField('=1+1')).toBe("'=1+1")
    expect(escapeCsvField('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(escapeCsvField('+82-10-1234-5678')).toBe("'+82-10-1234-5678")
    expect(escapeCsvField('-cmd')).toBe("'-cmd")
    expect(escapeCsvField('=HYPERLINK("http://x","y")')).toBe('"\'=HYPERLINK(""http://x"",""y"")"')
  })
})
