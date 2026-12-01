import { base, live, nowISO, store, touch } from '../db'
import { ApiError, byTr, companyName, type Ctx, employeeName, find, mutation, query } from '../http'
import { iso, monthEnd, monthStart, round2, today } from '../rules/dates'
import { annualLeaveEntitlement, leaveWorkDays } from '../rules/leave'
import type { CreditLeaveEntry, Employee, LeaveRecord, LeaveType } from '../types'
import { leaveTypesFor, type LockedPeriod, writeLeaveToGrid } from './leave-sync'

const emps = (c: Ctx, perm: string, companyUuid?: string) => {
  const s = c.scope(perm, companyUuid)
  return live(store.db.employees).filter((e) => s.has(e.companyUuid))
}
const typeOf = (uuid: string) => store.db.leaveTypes.find((t) => t.uuid === uuid)

const leaveRow = (l: LeaveRecord) => {
  const e = store.db.employees.find((x) => x.uuid === l.employeeUuid)!
  const t = typeOf(l.leaveTypeUuid)
  return { ...l, employeeName: employeeName(l.employeeUuid), companyUuid: e.companyUuid, companyName: companyName(e.companyUuid), typeName: t?.name ?? '—', attendanceCode: t?.attendanceCode ?? '', isPaid: t?.isPaid ?? false }
}
export type LeaveRow = ReturnType<typeof leaveRow>
export type LeaveInput = Pick<LeaveRecord, 'employeeUuid' | 'leaveTypeUuid' | 'startDate' | 'endDate' | 'note'>

function check(i: LeaveInput, e: Employee, selfUuid?: string) {
  if (i.endDate < i.startDate) throw new ApiError('Bitiş tarihi başlangıçtan önce olamaz.')
  if (i.startDate < e.employmentStartDate) throw new ApiError('İzin, işe giriş tarihinden önce başlayamaz.')
  if (e.exitDate && i.endDate > e.exitDate) throw new ApiError('İzin, işten çıkış tarihinden sonra bitemez.')
  if (live(store.db.leaves).some((l) => l.uuid !== selfUuid && l.employeeUuid === i.employeeUuid && l.startDate <= i.endDate && l.endDate >= i.startDate))
    throw new ApiError('Çalışanın bu tarihlerde başka bir izin kaydı var.', 409)
  const days = leaveWorkDays(i.startDate, i.endDate)
  if (!days) throw new ApiError('Seçilen aralık yalnızca tatil günlerinden oluşuyor.')
  const t = typeOf(i.leaveTypeUuid)
  if (!t || t.deletedAt || (t.companyUuid && t.companyUuid !== e.companyUuid)) throw new ApiError('İzin türü bu şirkette geçerli değil.')
  return { days, code: t.attendanceCode }
}
const uniq = (l: LockedPeriod[]) => [...new Map(l.map((x) => [`${x.companyUuid}${x.year}-${x.month}`, x])).values()]

function balance(e: Employee, year: number) {
  const at = iso(year, 12, 31) < today() ? iso(year, 12, 31) : today()
  const ent = annualLeaveEntitlement({ startDate: e.employmentStartDate, birthDate: e.birthDate, isRetired: e.isRetired, at })
  const used = live(store.db.leaves).filter((l) => l.employeeUuid === e.uuid && typeOf(l.leaveTypeUuid)?.countsAgainstBalance)
    .reduce((s, l) => {
      const a = l.startDate > iso(year, 1, 1) ? l.startDate : iso(year, 1, 1)
      const b = l.endDate < iso(year, 12, 31) ? l.endDate : iso(year, 12, 31)
      return a <= b ? s + leaveWorkDays(a, b) : s
    }, 0)
  const carried = store.db.leaveBalances.find((b) => b.employeeUuid === e.uuid && b.year === year)?.carriedDays ?? 0
  return {
    employeeUuid: e.uuid, fullName: `${e.firstName} ${e.lastName}`, companyUuid: e.companyUuid, companyName: companyName(e.companyUuid), year,
    employmentStartDate: e.employmentStartDate, serviceYears: ent.serviceYears, entitled: ent.days, used, carried, remaining: carried + ent.days - used,
  }
}
export type BalanceRow = ReturnType<typeof balance>

export const leaves = {
  list: query((c, p: { companyUuid?: string; employeeUuid?: string } = {}) => {
    const ok = new Set(emps(c, 'leaves:list', p.companyUuid).map((e) => e.uuid))
    return live(store.db.leaves).filter((l) => ok.has(l.employeeUuid) && (!p.employeeUuid || l.employeeUuid === p.employeeUuid)).map(leaveRow).sort((a, b) => b.startDate.localeCompare(a.startDate))
  }),
  create: mutation('İzin kaydı ekleme', (c, i: LeaveInput) => {
    const e = find(store.db.employees, i.employeeUuid, 'Çalışan')
    c.require('leaves:create', e.companyUuid)
    const { days, code } = check(i, e)
    const l: LeaveRecord = { ...base(), ...i, days }
    store.db.leaves.push(l)
    return { uuid: l.uuid, lockedPeriods: uniq(writeLeaveToGrid(e, l, code, 'apply')) }
  }),
  update: mutation('İzin kaydı güncelleme', (c, uuid: string, i: LeaveInput) => {
    const l = find(store.db.leaves, uuid, 'İzin kaydı')
    const oldE = find(store.db.employees, l.employeeUuid, 'Çalışan')
    const e = find(store.db.employees, i.employeeUuid, 'Çalışan')
    c.require('leaves:update', oldE.companyUuid)
    c.require('leaves:update', e.companyUuid)
    const { days, code } = check(i, e, uuid)
    const locked = writeLeaveToGrid(oldE, l, typeOf(l.leaveTypeUuid)?.attendanceCode ?? '', 'revert')
    touch(l, { ...i, days })
    locked.push(...writeLeaveToGrid(e, l, code, 'apply'))
    return { uuid, lockedPeriods: uniq(locked) }
  }),
  remove: mutation('İzin kaydı silme', (c, uuid: string) => {
    const l = find(store.db.leaves, uuid, 'İzin kaydı')
    const e = find(store.db.employees, l.employeeUuid, 'Çalışan')
    c.require('leaves:delete', e.companyUuid)
    touch(l, { deletedAt: nowISO() })
    return { uuid, lockedPeriods: uniq(writeLeaveToGrid(e, l, typeOf(l.leaveTypeUuid)?.attendanceCode ?? '', 'revert')) }
  }),
  balances: query((c, p: { companyUuid?: string; year: number; employeeUuid?: string }) =>
    emps(c, 'leaves:list', p.companyUuid).filter((e) => (p.employeeUuid ? e.uuid === p.employeeUuid : e.status === 'ACTIVE')).map((e) => balance(e, p.year))
      .sort((a, b) => Number(b.remaining < 0) - Number(a.remaining < 0) || a.fullName.localeCompare(b.fullName, 'tr'))),
  setCarried: mutation('Devreden izin güncelleme', (c, i: { employeeUuid: string; year: number; carriedDays: number }) => {
    c.require('leaves:update', find(store.db.employees, i.employeeUuid, 'Çalışan').companyUuid)
    const b = store.db.leaveBalances.find((x) => x.employeeUuid === i.employeeUuid && x.year === i.year)
    if (b) touch(b, { carriedDays: i.carriedDays })
    else store.db.leaveBalances.push({ ...base(), ...i })
  }),
  statistics: query((c, p: { companyUuid?: string } = {}) => {
    const list = emps(c, 'leaves:list', p.companyUuid)
    const ok = new Set(list.map((e) => e.uuid))
    const t = today()
    const [y, m] = t.split('-').map(Number)
    const all = live(store.db.leaves).filter((l) => ok.has(l.employeeUuid))
    return {
      onLeaveToday: all.filter((l) => l.startDate <= t && l.endDate >= t).map(leaveRow),
      daysThisMonth: all.reduce((s, l) => {
        const a = l.startDate > monthStart(y, m) ? l.startDate : monthStart(y, m)
        const b = l.endDate < monthEnd(y, m) ? l.endDate : monthEnd(y, m)
        return a <= b ? s + leaveWorkDays(a, b) : s
      }, 0),
      negative: list.filter((e) => e.status === 'ACTIVE' && balance(e, y).remaining < 0).length,
    }
  }),
  types: query((c, p: { companyUuid?: string } = {}) => {
    const s = c.scope('leaves:list')
    return (p.companyUuid ? leaveTypesFor(p.companyUuid) : live(store.db.leaveTypes).filter((t) => !t.companyUuid || s.has(t.companyUuid)))
      .map((t) => ({ ...t, companyName: t.companyUuid ? companyName(t.companyUuid) : 'Tüm şirketler', usage: live(store.db.leaves).filter((l) => l.leaveTypeUuid === t.uuid).length })).sort(byTr((t) => t.name))
  }),
  saveType: mutation('İzin türü kaydetme', (c, uuid: string | null, i: Pick<LeaveType, 'companyUuid' | 'name' | 'isPaid' | 'countsAgainstBalance' | 'attendanceCode'>) => {
    c.require('leaves:manage-types', i.companyUuid)
    if (!uuid) return void store.db.leaveTypes.push({ ...base(), ...i })
    const t = find(store.db.leaveTypes, uuid, 'İzin türü')
    c.require('leaves:manage-types', t.companyUuid)
    touch(t, i)
  }),
  removeType: mutation('İzin türü silme', (c, uuid: string) => {
    const t = find(store.db.leaveTypes, uuid, 'İzin türü')
    c.require('leaves:manage-types', t.companyUuid)
    if (live(store.db.leaves).some((l) => l.leaveTypeUuid === uuid)) throw new ApiError('Bu türde izin kayıtları var; silinemez.', 409)
    touch(t, { deletedAt: nowISO() })
  }),
}

const signed = (e: Pick<CreditLeaveEntry, 'type' | 'hours'>) => (e.type === 'CREDIT_USED' ? -e.hours : e.hours)
const creditRow = (x: CreditLeaveEntry) => {
  const e = store.db.employees.find((q) => q.uuid === x.employeeUuid)!
  return { ...x, signedHours: signed(x), employeeName: employeeName(x.employeeUuid), companyName: companyName(e.companyUuid) }
}
export type CreditRow = ReturnType<typeof creditRow>
type CreditInput = Pick<CreditLeaveEntry, 'employeeUuid' | 'date' | 'type' | 'hours' | 'note' | 'formNote'>
const checkCredit = (i: CreditInput) => {
  if (!i.hours || (i.type !== 'ADJUSTMENT' && i.hours < 0)) throw new ApiError('Saat sıfırdan büyük olmalı (yalnızca düzeltme eksi olabilir).')
}
const creditBalances = (c: Ctx, companyUuid?: string) =>
  emps(c, 'credit-leaves:list', companyUuid).map((e) => {
    const list = live(store.db.creditLeaves).filter((x) => x.employeeUuid === e.uuid)
    const sum = (t: CreditLeaveEntry['type']) => round2(list.filter((x) => x.type === t).reduce((s, x) => s + x.hours, 0))
    const earned = sum('OVERTIME_EARNED')
    const used = sum('CREDIT_USED')
    const adjustment = sum('ADJUSTMENT')
    return { employeeUuid: e.uuid, fullName: `${e.firstName} ${e.lastName}`, companyName: companyName(e.companyUuid), count: list.length, earned, used, adjustment, balance: round2(earned + adjustment - used) }
  }).filter((x) => x.count > 0).sort((a, b) => a.balance - b.balance)

export const creditLeaves = {
  list: query((c, p: { companyUuid?: string } = {}) => {
    const ok = new Set(emps(c, 'credit-leaves:list', p.companyUuid).map((e) => e.uuid))
    return live(store.db.creditLeaves).filter((x) => ok.has(x.employeeUuid)).map(creditRow).sort((a, b) => b.date.localeCompare(a.date))
  }),
  balances: query((c, p: { companyUuid?: string } = {}) => creditBalances(c, p.companyUuid)),
  statistics: query((c, p: { companyUuid?: string } = {}) => {
    const b = creditBalances(c, p.companyUuid)
    const ok = new Set(b.map((x) => x.employeeUuid))
    const month = today().slice(0, 7)
    return {
      total: round2(b.reduce((s, x) => s + x.balance, 0)),
      withCredit: b.filter((x) => x.balance > 0).length,
      negative: b.filter((x) => x.balance < 0).length,
      earnedThisMonth: round2(live(store.db.creditLeaves).filter((x) => ok.has(x.employeeUuid) && x.type === 'OVERTIME_EARNED' && x.date.startsWith(month)).reduce((s, x) => s + x.hours, 0)),
    }
  }),
  save: mutation('Alacak izin hareketi kaydetme', (c, uuid: string | null, i: CreditInput) => {
    checkCredit(i)
    c.require(uuid ? 'credit-leaves:update' : 'credit-leaves:create', find(store.db.employees, i.employeeUuid, 'Çalışan').companyUuid)
    if (!uuid) return void store.db.creditLeaves.push({ ...base(), ...i })
    const x = find(store.db.creditLeaves, uuid)
    c.require('credit-leaves:update', find(store.db.employees, x.employeeUuid).companyUuid)
    touch(x, i)
  }),
  remove: mutation('Alacak izin hareketi silme', (c, uuid: string) => {
    const x = find(store.db.creditLeaves, uuid)
    c.require('credit-leaves:delete', find(store.db.employees, x.employeeUuid).companyUuid)
    touch(x, { deletedAt: nowISO() })
  }),
}
