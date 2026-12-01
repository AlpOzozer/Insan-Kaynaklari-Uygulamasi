import { base, live, store, touch } from '../db'
import { ApiError, byTr, companyName, type Ctx, find, mutation, query } from '../http'
import { daysInMonth, iso, monthEnd, round2, shiftMonth } from '../rules/dates'
import { calculatePayroll, suggestedBes } from '../rules/payroll'
import type { Employee, PayrollEntry, TimesheetPeriod } from '../types'
import { monthlyNet } from './employees'
import { dayIndex, periodEmployees } from './leave-sync'

function entryFor(p: TimesheetPeriod, e: Employee): Pick<PayrollEntry, 'netSalary' | 'advance' | 'besAmount' | 'hasEnforcement' | 'note'> & { pinned: boolean } {
  const x = store.db.payrollEntries.find((r) => r.periodUuid === p.uuid && r.employeeUuid === e.uuid)
  if (x) return { ...x, pinned: true }
  const netSalary = monthlyNet(e.uuid, monthEnd(p.year, p.month)) ?? 0
  return { netSalary, advance: 0, besAmount: e.hasBes ? suggestedBes(netSalary) : 0, hasEnforcement: e.hasEnforcement, note: '', pinned: false }
}
function upsertEntry(p: TimesheetPeriod, e: Employee, patch: Partial<PayrollEntry> = {}) {
  const x = store.db.payrollEntries.find((r) => r.periodUuid === p.uuid && r.employeeUuid === e.uuid)
  if (x) return touch(x, patch)
  const { pinned: _, ...cur } = entryFor(p, e)
  const n: PayrollEntry = { ...base(), periodUuid: p.uuid, employeeUuid: e.uuid, ...cur, ...patch }
  store.db.payrollEntries.push(n)
  return n
}
/** Gönderimde maaşlar döneme sabitlenir */
export const pinPayrollEntries = (p: TimesheetPeriod) => {
  for (const e of periodEmployees(p)) upsertEntry(p, e)
}

function compute(p: TimesheetPeriod) {
  const idx = dayIndex(p.uuid)
  const periodKey = `${p.year}-${String(p.month).padStart(2, '0')}`
  const dates = Array.from({ length: daysInMonth(p.year, p.month) }, (_, i) => iso(p.year, p.month, i + 1))
  return periodEmployees(p).map((e) => {
    const x = entryFor(p, e)
    const codes = dates.flatMap((d) => idx.code(e.uuid, d) ?? [])
    const r = calculatePayroll({ ...x, year: p.year, month: p.month, codes })
    const payment = live(store.db.payments).find((q) => q.sourcePeriodUuid === p.uuid && q.employeeUuid === e.uuid)
    return {
      employeeUuid: e.uuid, fullName: `${e.firstName} ${e.lastName}`, position: e.position, iban: e.iban, suggestedBes: suggestedBes(x.netSalary), employeeHasBes: e.hasBes,
      ...x, ...r, payment: payment ? { uuid: payment.uuid, status: payment.status, amount: payment.amount } : null, periodKey,
    }
  }).sort(byTr((x) => x.fullName))
}
export type PayrollRow = ReturnType<typeof compute>[number]

const getPeriod = (c: Ctx, uuid: string, perm: string) => {
  const p = find(store.db.periods, uuid, 'Puantaj')
  c.require(perm, p.companyUuid)
  return p
}

export const payroll = {
  period: query((c, uuid: string) => {
    const p = getPeriod(c, uuid, 'payroll:list')
    const co = find(store.db.companies, p.companyUuid)
    const next = shiftMonth(p.year, p.month, 1)
    return {
      uuid, year: p.year, month: p.month, status: p.status, companyUuid: p.companyUuid, companyName: companyName(p.companyUuid), rows: compute(p),
      paymentDate: iso(next.year, next.month, Math.min(co.salaryDay, daysInMonth(next.year, next.month))),
      canUpdate: c.can('payroll:update', p.companyUuid), canGenerate: c.can('payroll:generate', p.companyUuid),
    }
  }),
  updateEntry: mutation('Maaş girdisi güncelleme', (c, uuid: string, employeeUuid: string, patch: Partial<Pick<PayrollEntry, 'netSalary' | 'advance' | 'besAmount' | 'hasEnforcement' | 'note'>>) => {
    const p = getPeriod(c, uuid, 'payroll:update')
    const e = periodEmployees(p).find((x) => x.uuid === employeeUuid)
    if (!e) throw new ApiError('Çalışan bu dönemde yok.', 404)
    for (const k of ['netSalary', 'advance', 'besAmount'] as const) {
      const v = patch[k]
      if (v !== undefined && !(v >= 0)) throw new ApiError('Tutar sıfırdan küçük olamaz.')
      if (v !== undefined) patch[k] = round2(v)
    }
    upsertEntry(p, e, patch)
  }),
  /** İdempotent: bekleyen ödemeleri günceller, ödenmiş/iptal edilmişlere dokunmaz. */
  generatePayments: mutation('Maaş ödemelerini üretme', (c, uuid: string) => {
    const p = getPeriod(c, uuid, 'payroll:generate')
    const co = find(store.db.companies, p.companyUuid)
    pinPayrollEntries(p)
    const next = shiftMonth(p.year, p.month, 1)
    const paymentDate = iso(next.year, next.month, Math.min(co.salaryDay, daysInMonth(next.year, next.month)))
    const r = { created: 0, updated: 0, skipped: 0, missingIban: [] as string[], missingSalary: [] as string[], total: 0 }
    for (const x of compute(p)) {
      if (!x.netSalary) r.missingSalary.push(x.fullName)
      const cur = live(store.db.payments).find((q) => q.sourcePeriodUuid === p.uuid && q.employeeUuid === x.employeeUuid)
      if (cur && cur.status !== 'PENDING') {
        r.skipped++
        continue
      }
      if (x.payable <= 0) {
        if (cur) touch(cur, { deletedAt: new Date().toISOString() })
        r.skipped++
        continue
      }
      if (!x.iban) r.missingIban.push(x.fullName)
      r.total = round2(r.total + x.payable)
      if (cur) {
        touch(cur, { amount: x.payable, paymentDate })
        r.updated++
      } else {
        store.db.payments.push({
          ...base(), companyUuid: p.companyUuid, employeeUuid: x.employeeUuid, type: 'SALARY', amount: x.payable, period: x.periodKey, paymentDate,
          status: 'PENDING', bankName: '', note: 'Maaş hesabından üretildi', sourcePeriodUuid: p.uuid,
        })
        r.created++
      }
    }
    return r
  }),
  /** Muhasebe/Yönetici panosu: son puantajlardan şirket bazlı maaş yükü */
  statistics: query((c, p: { companyUuid?: string; year: number; month: number }) => {
    const s = c.scope('payroll:list', p.companyUuid)
    return live(store.db.periods).filter((x) => s.has(x.companyUuid) && x.year === p.year && x.month === p.month)
      .map((x) => ({ companyUuid: x.companyUuid, name: companyName(x.companyUuid), payable: round2(compute(x).reduce((t, q) => t + q.payable, 0)) }))
  }),
}
