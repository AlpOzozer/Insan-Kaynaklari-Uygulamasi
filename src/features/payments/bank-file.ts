import { toCsv } from '@/lib/excel'
import { PAYMENT_TYPE } from '@/lib/labels'
import { fmtDate, fmtPeriodKey } from '@/lib/utils'
import type { PaymentRow } from '@/server/modules/org'
import type { Bank, CompanyBankAccount } from '@/server/types'

type Ctx = { p: PaymentRow; i: number; a: CompanyBankAccount; amount: string; note: string }
type Column = [string, (c: Ctx) => string | number]
const no: Column = ['Sıra No', (c) => c.i + 1]
const name: Column = ['Alıcı Adı Soyadı', (c) => c.p.employeeName]
const iban: Column = ['Alıcı IBAN', (c) => c.p.iban]
const amount: Column = ['Tutar', (c) => c.amount]
const note: Column = ['Açıklama', (c) => c.note]
const date: Column = ['Ödeme Tarihi', (c) => fmtDate(c.p.paymentDate)]
const from: Column = ['Gönderen IBAN', (c) => c.a.iban]
const cur: Column = ['Para Birimi', () => 'TRY']

/** Sütun sıraları örnektir; bankaların kesin şablonları netleşince yalnızca burası güncellenir (§11.5/7, §12.3/5). */
const TEMPLATES: Record<Bank, Column[]> = {
  GARANTI: [from, iban, name, amount, cur, note, date],
  ISBANK: [no, name, iban, amount, note],
  ZIRAAT: [no, iban, name, amount, cur, note],
  YAPIKREDI: [name, iban, amount, cur, date, note],
  AKBANK: [iban, name, amount, note, date],
  GENERIC: [no, name, iban, amount, cur, date, note],
}
export function bankFile(a: CompanyBankAccount, list: PaymentRow[], period: string) {
  const cols = TEMPLATES[a.bank]
  const rows = list.map((p, i) => {
    const c: Ctx = { p, i, a, amount: p.amount.toFixed(2).replace('.', ','), note: `${fmtPeriodKey(period)} ${PAYMENT_TYPE[p.type]}` }
    return cols.map(([, f]) => f(c))
  })
  return toCsv([cols.map(([h]) => h), ...rows])
}
