import type { ISODate } from '../types'
import { addDays } from './dates'

const FIXED: Record<string, string> = {
  '01-01': 'Yılbaşı',
  '04-23': 'Ulusal Egemenlik ve Çocuk Bayramı',
  '05-01': 'Emek ve Dayanışma Günü',
  '05-19': 'Atatürk’ü Anma, Gençlik ve Spor Bayramı',
  '07-15': 'Demokrasi ve Millî Birlik Günü',
  '08-30': 'Zafer Bayramı',
  '10-29': 'Cumhuriyet Bayramı',
}
/** Dini bayramlar her yıl güncellenmelidir (§9.3, §11.5/5). */
const RELIGIOUS: Array<[ISODate, number, string]> = [
  ['2026-03-20', 3, 'Ramazan Bayramı'],
  ['2026-05-27', 4, 'Kurban Bayramı'],
  ['2027-03-09', 3, 'Ramazan Bayramı'],
  ['2027-05-16', 4, 'Kurban Bayramı'],
]
const religious = new Map<ISODate, string>()
for (const [start, n, name] of RELIGIOUS) for (let i = 0; i < n; i++) religious.set(addDays(start, i), name)

export const holidayName = (d: ISODate): string | undefined => FIXED[d.slice(5)] ?? religious.get(d)
export const isHoliday = (d: ISODate) => holidayName(d) !== undefined
