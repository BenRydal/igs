import { describe, expect, it } from 'vitest'
import { classifyCsvHeaders } from './detect-file-kind'

describe('classifyCsvHeaders', () => {
  it('recognises each data kind', () => {
    expect(classifyCsvHeaders('time,x,y')).toBe('movement')
    expect(classifyCsvHeaders('time,lat,lng')).toBe('gps')
    expect(classifyCsvHeaders('time,latitude,longitude,elevation')).toBe('gps')
    expect(classifyCsvHeaders('time,speaker,talk')).toBe('conversation')
    expect(classifyCsvHeaders('code,start,end')).toBe('codes')
    expect(classifyCsvHeaders('start,end')).toBe('codes')
  })

  it('ignores case, quotes, spacing, column order and a byte-order mark', () => {
    expect(classifyCsvHeaders('\uFEFF"Time", "Y" ,X')).toBe('movement')
    expect(classifyCsvHeaders('Talk,Speaker,TIME')).toBe('conversation')
  })

  it('prefers GPS over x/y when a file has both', () => {
    expect(classifyCsvHeaders('time,x,y,lat,lng')).toBe('gps')
  })

  it('reports anything else as unknown', () => {
    expect(classifyCsvHeaders('')).toBe('unknown')
    expect(classifyCsvHeaders('time,x')).toBe('unknown')
    expect(classifyCsvHeaders('name,notes')).toBe('unknown')
  })
})
