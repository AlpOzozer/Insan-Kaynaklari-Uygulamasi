import { describe, expect, it } from 'vitest'
import { addMonths, fullYears, monthDays } from './dates'
import { annualLeaveEntitlement, birthdayInfo, deriveLeaveRuns, leaveWorkDays, probationInfo } from './leave'
import { calculatePayroll } from './payroll'
import { matchPerson, nameKey, type PdksRow, suggestDays } from './pdks'

const pay = (codes: string[], o: Partial<Parameters<typeof calculatePayroll>[0]> = {}) =>
  calculatePayroll({ netSalary: 30000, year: 2026, month: 11, codes, besAmount: 0, hasEnforcement: false, advance: 0, ...o })
const n = (k: number, c = 'N') => Array<string>(k).fill(c)

describe('maaş hesabı §9.2', () => {
  it('tam ay', () => expect(pay(n(30)).payable).toBe(30000))
  it('31 günlük tam ay kesinti üretmez', () => expect(pay(n(31), { month: 10 }).deductionDays).toBe(0))
  it('boş günler kesinti sayılır', () => expect(pay(n(28)).payable).toBe(28000))
  it('R, E, Ü, M, Ç tam; Y yarım kesinti', () =>
    expect(pay([...n(24), 'R', 'E', 'Ü', 'M', 'Ç', 'Y']).deductionDays).toBe(5.5))
  it('RÇ bir yevmiye ekler', () => expect(pay([...n(29), 'RÇ']).net).toBe(31000))
  it('sıra: BES → icra → avans', () => {
    const r = pay(n(30), { besAmount: 900, hasEnforcement: true, advance: 5000 })
    expect([r.net, r.enforcement, r.payable]).toEqual([29100, 7275, 16825])
  })
  it('Şubat ayın gün sayısını kullanır', () => {
    const r = pay(n(28), { month: 2 })
    expect([r.deductionDays, r.payable]).toEqual([0, 30000])
    expect(pay([], { month: 2 }).payable).toBe(0)
  })
  it('negatife düşmez', () => expect(pay(n(30), { advance: 99999 }).payable).toBe(0))
  it('kuruşa yuvarlar', () => expect(pay(n(29), { netSalary: 10000 }).deductionAmount).toBe(333.33))
})

describe('izin', () => {
  const ent = (startDate: string, o = {}) => annualLeaveEntitlement({ startDate, isRetired: false, at: '2026-12-01', ...o }).days
  it('md.53 basamakları', () => {
    expect(ent('2026-01-10')).toBe(0)
    expect(ent('2025-12-01')).toBe(14)
    expect(ent('2021-12-01')).toBe(14)
    expect(ent('2020-12-01')).toBe(20)
    expect(ent('2011-12-02')).toBe(20)
    expect(ent('2011-12-01')).toBe(26)
  })
  it('emekli / yaş alt sınırı', () => {
    expect(ent('2024-01-01', { isRetired: true })).toBe(20)
    expect(ent('2024-01-01', { birthDate: '1976-12-01' })).toBe(20)
    expect(ent('2026-06-01', { isRetired: true })).toBe(0)
  })
  it('pazar ve resmi tatil sayılmaz', () => expect(leaveWorkDays('2026-10-26', '2026-11-01')).toBe(5))
  it('tatil bloğu izni bölmez', () => {
    const g: Record<string, string> = { '2026-11-06': 'Yİ', '2026-11-07': 'Yİ', '2026-11-08': 'H', '2026-11-09': 'Yİ', '2026-11-10': 'N', '2026-11-11': 'Yİ' }
    const r = deriveLeaveRuns(monthDays(2026, 11), (d) => g[d] ?? null, new Set(['Yİ']))
    expect(r.map((x) => [x.start, x.end, x.days])).toEqual([['2026-11-06', '2026-11-09', 3], ['2026-11-11', '2026-11-11', 1]])
  })
  it('deneme süresi', () => {
    expect(probationInfo('2026-06-16', 2, '2026-12-01')).toMatchObject({ daysToSix: 15, status: 'KRİTİK', warnings: ['6 AYA 15 GÜN'] })
    expect(probationInfo('2026-10-01', 2, '2026-12-01')).toMatchObject({ status: 'TAKİPTE', warnings: ['2 AY BUGÜN'] })
    expect(probationInfo('2026-06-01', 2, '2026-12-01').status).toBe('6 AY DOLDU')
  })
  it('doğum günü', () => {
    expect(birthdayInfo('1990-12-01', '2026-12-01')).toMatchObject({ daysLeft: 0, age: 36, turningAge: 36 })
    expect(birthdayInfo('1990-01-01', '2026-12-01')).toMatchObject({ daysLeft: 31, age: 36, turningAge: 37 })
  })
  it('tarih yardımcıları', () => {
    expect(addMonths('2026-08-31', 6)).toBe('2027-02-28')
    expect(fullYears('2000-12-02', '2026-12-01')).toBe(25)
  })
})

describe('PDKS §9.3', () => {
  const row = (d: number, entry = '', exit = '', status = ''): PdksRow => ({ cardNo: '1', name: 'A B', date: `2026-10-${String(d).padStart(2, '0')}`, entry, exit, status })
  const run = (rows: PdksRow[], o: Partial<Parameters<typeof suggestDays>[0]> = {}) =>
    suggestDays({ rows, year: 2026, month: 10, startDate: '2020-01-01', leaveCodeOn: () => null, reportLastDate: '2026-10-31', ...o })
  it('ad eşleştirme', () => {
    expect(nameKey('IŞIL  Çağrı')).toBe(nameKey('çağri işil'))
    const list = [{ uuid: 'x', name: 'Ayşe Gül', pdksCardNo: '0042' }, { uuid: 'y', name: 'Ali Can', pdksCardNo: '' }, { uuid: 'z', name: 'Can Ali', pdksCardNo: '' }]
    expect(matchPerson({ cardNo: '42', name: '?' }, list)).toEqual({ uuid: 'x', by: 'card' })
    expect(matchPerson({ cardNo: '', name: 'GUL AYSE' }, list)).toEqual({ uuid: 'x', by: 'name' })
    expect(matchPerson({ cardNo: '', name: 'Ali Can' }, list)).toBeNull()
  })
  it('giriş-çıkış kodları', () => {
    const r = run([row(1, '09:00', '18:00'), row(29, '09:00', '18:00'), row(5, '09:00'), row(4, '09:00', '18:00', 'Hafta Tatili'), row(11, '', '', 'Hafta Tatili')])
    expect([r[0].code, r[28].code, r[10].code]).toEqual(['N', 'RÇ', 'H'])
    expect(r[4]).toMatchObject({ code: 'N', flags: ['NO_EXIT'] })
    expect(r[3].flags).toContain('WORKED_ON_WEEKLY_HOLIDAY')
  })
  it('işe giriş günü G, öncesi boş, çıkış sonrası Ç', () => {
    const r = run([row(5, '09:00', '18:00'), row(6, '09:00', '18:00')], { startDate: '2026-10-05', exitDate: '2026-10-06' })
    expect([r[3].code, r[4].code, r[5].code, r[6].code]).toEqual([null, 'G', 'N', 'Ç'])
  })
  it('çoklu satır birleşir', () => expect(run([row(1, '09:00', ''), row(1, '', '18:00')])[0]).toMatchObject({ code: 'N', flags: [] }))
  it('durumlar ve izin kaydı', () => {
    const r = run([row(1, '', '', 'ALACAK İZİN'), row(2, '', '', 'SAĞLIK RAPORU'), row(3, '', '', 'Ücretli İzin'), row(5, '', '', 'Devamsız'), row(6, '', '', 'Devamsız'), row(29, '', '', 'Devamsız'), row(7, '', '', 'Xyz')], { leaveCodeOn: (d) => (d === '2026-10-06' ? 'Yİ' : null) })
    expect([1, 2, 3, 5, 6, 29].map((d) => r[d - 1].code)).toEqual(['SZ', 'R', 'Üİ', null, 'Yİ', 'T'])
    expect(r[6].flags).toEqual(['UNKNOWN_STATUS'])
  })
  it('ay başı / sonu devamsızlık blokları', () => {
    const r = run(Array.from({ length: 31 }, (_, i) =>
      i === 3 ? row(4, '', '', 'Hafta Tatili') : i < 4 || i > 26 ? row(i + 1, '', '', 'Devamsız') : row(i + 1, '09:00', '18:00')))
    expect(r[0].flags).toContain('START_ABSENT')
    expect(r[30].flags).toContain('END_ABSENT')
    expect(r[28].code).toBe('T')
    expect(r[10].flags).toEqual([])
  })
})
