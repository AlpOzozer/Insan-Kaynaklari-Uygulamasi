import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { cellTime, parseCsv, parseEmployees, parsePdks, readSheets, toCsv } from './excel'
import { isValidIban, makeIban } from './iban'
import { isPersonName, lettersOnly, parseNum, splitName } from './utils'

const xlsx = async (name: string, rows: unknown[][]) => {
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet(name).addRows(rows)
  return new File([(await wb.xlsx.writeBuffer()) as ArrayBuffer], 'a.xlsx')
}
describe('excel', () => {
  it('düz PDKS raporu: tarih ve saat hücreleri', async () => {
    const f = await xlsx('R', [['Kişi Bazında Giriş-Çıkış'], ['Kart No', 'Ad Soyad', 'Tarih', 'Giriş', 'Çıkış', 'Durum'], ['0042', 'Ayşe Gül', new Date(Date.UTC(2026, 10, 2)), 0.375, '18:05', ''], [42, 'Ayşe Gül', '03.11.2026', '', '', 'Devamsız']])
    expect(parsePdks(await readSheets(f))).toEqual([
      { cardNo: '0042', name: 'Ayşe Gül', date: '2026-11-02', entry: '09:00', exit: '18:05', status: '' },
      { cardNo: '42', name: 'Ayşe Gül', date: '2026-11-03', entry: '', exit: '', status: 'Devamsız' },
    ])
  })
  it('kişi bloklu PDKS raporu', () => {
    const r = parsePdks([{ name: 'x', rows: [['Kart No:', '7', 'Adı Soyadı:', 'Ali Can'], ['Tarih', 'Giriş', 'Çıkış'], ['02.11.2026', '09:00', '18:00'], ['Kart No: 8', null, 'Adı Soyadı: Veli Er'], ['Tarih', 'Giriş', 'Çıkış'], ['02.11.2026', '10:00', '']] }])
    expect(r.map((x) => [x.cardNo, x.name, x.entry])).toEqual([['7', 'Ali Can', '09:00'], ['8', 'Veli Er', '10:00']])
  })
  it('çalışan listesi ANA PERSONEL', async () => {
    const f = await xlsx('ANA PERSONEL', [['LİSTE'], ['Adı Soyadı', 'Şube', 'Görevi', 'İşe Giriş Tarihi', 'Net Maaş'], ['Işıl Koç', 'Şube A', 'Garson', '01.02.2025', '32.500,50']])
    expect(parseEmployees(await readSheets(f))).toMatchObject([{ line: 3, fullName: 'Işıl Koç', company: 'Şube A', startDate: '2025-02-01', netSalary: 32500.5, errors: [] }])
  })
  it('kişi adı yalnızca harf', () => {
    expect(lettersOnly(' 1Işıl  Ç4ağrı-@_Öz.😀')).toBe('Işıl ÇağrıÖz')
    expect(lettersOnly('Ali ')).toBe('Ali ')
    expect(splitName('Ayşe Nur Kaya')).toEqual({ firstName: 'Ayşe Nur', lastName: 'Kaya' })
    expect(splitName('Ayşe Nur Kaya', 'Nur Kaya')).toEqual({ firstName: 'Ayşe', lastName: 'Nur Kaya' })
    expect(splitName('Ali', 'Kaya')).toEqual({ firstName: 'Ali', lastName: '' })
    expect([isPersonName('Şule Gül'), isPersonName('Ali2'), isPersonName('')]).toEqual([true, false, false])
  })
  it('csv, formül koruması, sayı, saat, IBAN', () => {
    expect(parseCsv('a;"b;""c"\r\n1;2')).toEqual([['a', 'b;"c'], ['1', '2']])
    expect(toCsv([['=1+1', 5]])).toBe("﻿'=1+1;5")
    expect([parseNum('1.234,50'), parseNum('32.000'), parseNum('12.5'), parseNum('₺ 5'), parseNum('abc')]).toEqual([1234.5, 32000, 12.5, 5, null])
    expect([cellTime('00:00'), cellTime('02.11.2026 08:30'), cellTime(0.5)]).toEqual(['', '08:30', '12:00'])
    expect(isValidIban(makeIban('9999900000000000000001'))).toBe(true)
    expect(isValidIban('TR00')).toBe(false)
  })
})
