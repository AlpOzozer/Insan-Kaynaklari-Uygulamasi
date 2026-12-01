import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...i: ClassValue[]) => twMerge(clsx(i))

const money = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' })
const money0 = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 })
const num = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 })
export const fmtMoney = (n: number | null | undefined) => (n == null ? '—' : money.format(n))
export const fmtMoney0 = (n: number) => money0.format(n)
export const fmtNum = (n: number) => num.format(n)
export const fmtDate = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '—')
export const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—')
export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
export const fmtPeriod = (y: number, m: number) => `${MONTHS[m - 1]} ${y}`
export const fmtPeriodKey = (k: string) => fmtPeriod(Number(k.slice(0, 4)), Number(k.slice(5)))
/** Kişi adı: yalnızca harf ve sözcük arası boşluk */
export const lettersOnly = (s: string) => s.normalize('NFC').replace(/[^\p{L}\s]/gu, '').replace(/\s+/g, ' ').trimStart()
export const isPersonName = (s: string) => /^\p{L}+( \p{L}+)*$/u.test(s)
/** Tam adı ad ve soyada ayırır; kayıtlı soyad yoksa son sözcük soyad sayılır */
export function splitName(name: string, lastName?: string) {
  if (lastName && name.endsWith(` ${lastName}`)) return { firstName: name.slice(0, -lastName.length - 1), lastName }
  const i = name.lastIndexOf(' ')
  return i < 0 ? { firstName: name, lastName: '' } : { firstName: name.slice(0, i), lastName: name.slice(i + 1) }
}
export const tr = (s: string) => s.toLocaleLowerCase('tr')
/** "1.234,50" / "1234.5" → sayı */
export const parseNum = (s: string | number | null | undefined): number | null => {
  if (typeof s === 'number') return s
  if (!s) return null
  let t = String(s).replace(/[₺\sTL]/gi, '')
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return t && Number.isFinite(n) ? n : null
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
