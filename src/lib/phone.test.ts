import { expect, it } from 'vitest'
import { COUNTRY_CODES, joinPhone, phoneDigits, phoneError, splitPhone } from './phone'

it('ülke listesi tekil ve Türkiye ile başlar', () => {
  expect(COUNTRY_CODES[0].value).toBe('+90')
  expect(new Set(COUNTRY_CODES.map((c) => c.value)).size).toBe(COUNTRY_CODES.length)
})
it('numara süzme', () => {
  expect(phoneDigits('0532 abc-123 45 67', '+90')).toBe('5321234567')
  expect(phoneDigits('+90 532 123 45 67', '+90')).toBe('5321234567')
  expect(phoneDigits('00905321234567', '+90')).toBe('5321234567')
  expect(phoneDigits('53212345678', '+90')).toBe('5321234567')
  expect(phoneDigits('+49 151 234', '+49')).toBe('151234')
})
it('doğrulama', () => {
  expect(phoneError('+90', '')).toBeNull()
  expect(phoneError('+90', '5321234567')).toBeNull()
  expect(phoneError('+90', '532')).toContain('10 haneli')
  expect(phoneError('+49', '15123456789')).toBeNull()
  expect(phoneError('+999', '12345')).toContain('Ülke')
})
it('birleştir / ayır', () => {
  expect(splitPhone(joinPhone('+49', '15123'))).toEqual({ countryCode: '+49', phoneNumber: '15123' })
  expect(splitPhone('0500 000 00 11')).toEqual({ countryCode: '+90', phoneNumber: '5000000011' })
  expect(splitPhone('')).toEqual({ countryCode: '+90', phoneNumber: '' })
  expect(joinPhone('+90', '')).toBe('')
})
