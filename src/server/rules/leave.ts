import type { ISODate } from '../types'
import { addDays, addMonths, diffDays, fullYears, isSunday, rangeDays } from './dates'
import { isHoliday } from './holidays'

/** §9.4 — İş Kanunu md.53 */
export function annualLeaveEntitlement(p: {
  startDate: ISODate
  birthDate?: ISODate | ''
  isRetired: boolean
  at: ISODate
}): { serviceYears: number; days: number } {
  const serviceYears = Math.max(0, fullYears(p.startDate, p.at))
  if (p.at < p.startDate || serviceYears < 1) return { serviceYears, days: 0 }
  let days = serviceYears <= 5 ? 14 : serviceYears < 15 ? 20 : 26
  const age = p.birthDate ? fullYears(p.birthDate, p.at) : null
  if (p.isRetired || (age !== null && (age <= 18 || age >= 50))) days = Math.max(20, days)
  return { serviceYears, days }
}

/** Pazar ve resmi tatiller izin gününden sayılmaz. */
export const leaveWorkDays = (a: ISODate, b: ISODate) =>
  rangeDays(a, b).filter((d) => !isSunday(d) && !isHoliday(d)).length

export interface ProbationInfo {
  probationEnd: ISODate
  twoMonth: ISODate
  sixMonth: ISODate
  daysToSix: number
  status: 'TAKİPTE' | 'KRİTİK' | '6 AY DOLDU'
  warnings: string[]
}
/** §9.5 */
export function probationInfo(startDate: ISODate, probationMonths: number, at: ISODate): ProbationInfo {
  const twoMonth = addMonths(startDate, 2)
  const sixMonth = addMonths(startDate, 6)
  const daysToSix = diffDays(at, sixMonth)
  const warnings: string[] = []
  if (twoMonth === at) warnings.push('2 AY BUGÜN')
  if (daysToSix === 15) warnings.push('6 AYA 15 GÜN')
  else if (daysToSix > 0 && daysToSix < 15) warnings.push('6 AYA 15 GÜNDEN AZ')
  return {
    probationEnd: addMonths(startDate, probationMonths),
    twoMonth,
    sixMonth,
    daysToSix,
    status: daysToSix <= 0 ? '6 AY DOLDU' : daysToSix <= 15 ? 'KRİTİK' : 'TAKİPTE',
    warnings,
  }
}

/** Kalan gün (bugün = 0), mevcut yaş, gireceği yaş */
export function birthdayInfo(birthDate: ISODate, at: ISODate) {
  const year = Number(at.slice(0, 4))
  const age = fullYears(birthDate, at)
  const inYear = (y: number) => {
    const md = birthDate.slice(5)
    const leap = new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1
    return `${y}-${md === '02-29' && !leap ? '02-28' : md}`
  }
  const next = inYear(year) >= at ? inYear(year) : inYear(year + 1)
  return { nextDate: next, daysLeft: diffDays(at, next), age, turningAge: Number(next.slice(0, 4)) - Number(birthDate.slice(0, 4)) }
}

/** Pazar / resmi tatil / hafta tatili hücresi — izin yazılmaz, izin bloğunu bölmez. */
export const isRestCell = (d: ISODate, code: string | null) => {
  if (code === 'H' || code === 'T') return true
  return !code && (isSunday(d) || isHoliday(d))
}
/** İzin yazılabilecek gün mü? */
export const isLeaveWritable = (d: ISODate, code: string | null) =>
  !isSunday(d) && !isHoliday(d) && code !== 'H' && code !== 'T' && code !== 'Ç'

/** İki tarih arasındaki (uçlar hariç) her gün dinlenme günü mü? */
export const onlyRestBetween = (a: ISODate, b: ISODate, codeOf: (d: ISODate) => string | null) => {
  for (let d = addDays(a, 1); d < b; d = addDays(d, 1)) if (!isRestCell(d, codeOf(d))) return false
  return true
}

/** §6.4/2 — ızgaradan izin türetme: ardışık aynı kod = tek kayıt; araya giren tatil bloğu bölmez. */
export function deriveLeaveRuns(days: ISODate[], codeOf: (d: ISODate) => string | null, leaveCodes: Set<string>) {
  type Run = { code: string; start: ISODate; end: ISODate; days: number }
  const runs: Run[] = []
  let cur: Run | null = null
  for (const d of days) {
    const c = codeOf(d)
    if (c && leaveCodes.has(c)) {
      if (cur && cur.code === c) {
        cur.end = d
        cur.days++
      } else {
        cur = { code: c, start: d, end: d, days: 1 }
        runs.push(cur)
      }
    } else if (!isRestCell(d, c)) cur = null
  }
  return runs
}
