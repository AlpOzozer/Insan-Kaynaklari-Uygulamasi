import type { ISODate } from '../types'

const p2 = (n: number) => String(n).padStart(2, '0')
/** Tüm tarihler gün bazlıdır; saat dilimi kaymasını önlemek için UTC üzerinden hesaplanır. */
export const iso = (y: number, m: number, d: number): ISODate => `${y}-${p2(m)}-${p2(d)}`
export const toUTC = (s: ISODate) => new Date(`${s}T00:00:00Z`)
export const fromUTC = (d: Date): ISODate => d.toISOString().slice(0, 10)
export const today = (): ISODate => {
  const n = new Date()
  return iso(n.getFullYear(), n.getMonth() + 1, n.getDate())
}
export const isISODate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+toUTC(s)) && fromUTC(toUTC(s)) === s
export const addDays = (s: ISODate, n: number): ISODate => fromUTC(new Date(+toUTC(s) + n * 864e5))
export const diffDays = (a: ISODate, b: ISODate) => Math.round((+toUTC(b) - +toUTC(a)) / 864e5)
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
export const monthStart = (y: number, m: number) => iso(y, m, 1)
export const monthEnd = (y: number, m: number) => iso(y, m, daysInMonth(y, m))
export const monthDays = (y: number, m: number): ISODate[] =>
  Array.from({ length: daysInMonth(y, m) }, (_, i) => iso(y, m, i + 1))
export const dayOfWeek = (s: ISODate) => toUTC(s).getUTCDay()
export const isSunday = (s: ISODate) => dayOfWeek(s) === 0
export const addMonths = (s: ISODate, n: number): ISODate => {
  const [y, m, d] = s.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + n, 1))
  const ny = t.getUTCFullYear()
  const nm = t.getUTCMonth() + 1
  return iso(ny, nm, Math.min(d, daysInMonth(ny, nm)))
}
export const shiftMonth = (y: number, m: number, n: number) => {
  const t = new Date(Date.UTC(y, m - 1 + n, 1))
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1 }
}
/** Tamamlanmış yıl sayısı (yaş, hizmet yılı) */
export const fullYears = (from: ISODate, at: ISODate) => {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ay, am, ad] = at.split('-').map(Number)
  return ay - fy - (am < fm || (am === fm && ad < fd) ? 1 : 0)
}
export const rangeDays = (a: ISODate, b: ISODate): ISODate[] => {
  const out: ISODate[] = []
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d)
  return out
}
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
