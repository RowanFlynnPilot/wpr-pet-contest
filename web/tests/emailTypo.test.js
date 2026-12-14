import { describe, expect, it } from 'vitest'
import { suggestEmail } from '../src/lib/emailTypo.js'

describe('suggestEmail', () => {
  it('corrects a slipped well-known domain and keeps the name as typed', () => {
    expect(suggestEmail('Pat.Smith@gmial.com')).toBe('Pat.Smith@gmail.com')
    expect(suggestEmail('pat@gmail.con')).toBe('pat@gmail.com')
    expect(suggestEmail('pat@gmail.co')).toBe('pat@gmail.com')
    expect(suggestEmail('pat@gamil.com')).toBe('pat@gmail.com')
    expect(suggestEmail('pat@yaho.com')).toBe('pat@yahoo.com')
    expect(suggestEmail('pat@hotmial.com')).toBe('pat@hotmail.com')
    expect(suggestEmail('pat@outlok.com')).toBe('pat@outlook.com')
    expect(suggestEmail('pat@iclould.com')).toBe('pat@icloud.com')
    expect(suggestEmail('pat@charter.nte')).toBe('pat@charter.net')
  })

  it('fixes a slipped ending on a host it does not know', () => {
    expect(suggestEmail('pat@ourclinic.con')).toBe('pat@ourclinic.com')
    expect(suggestEmail('pat@ourclub.ogr')).toBe('pat@ourclub.org')
  })

  it('says nothing about addresses that look right', () => {
    for (const ok of ['pat@gmail.com', 'pat@GMAIL.com', 'pat@wausauschools.org', 'pat@dwave.net', 'pat@mail.com', 'pat@email.com', 'pat@ymail.com', 'pat@mac.com', 'pat@uwsp.edu', 'pat@example.co', 'pat@aim.com']) {
      expect(suggestEmail(ok), ok).toBeNull()
    }
  })

  it('says nothing until there is an address to judge', () => {
    for (const not of ['', 'pat', 'pat@', 'pat@gmail', '@gmail.con', 'pat smith@gmial.com', null, undefined]) expect(suggestEmail(not)).toBeNull()
  })
})
