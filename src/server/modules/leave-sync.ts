import { base, live, store, touch } from '../db'
import { addDays, monthDays, monthEnd, monthStart } from '../rules/dates'
import { deriveLeaveRuns, isLeaveWritable, leaveWorkDays, onlyRestBetween } from '../rules/leave'
import type { AttendanceCode, Employee, ISODate, LeaveRecord, LeaveType, TimesheetDay, TimesheetPeriod } from '../types'

/** Global kodlar + şirkete özel kodlar (aynı kod şirkette tanımlıysa globali ezer) */
export function codesFor(companyUuid: string): AttendanceCode[] {
  const all = live(store.db.attendanceCodes).filter((c) => !c.companyUuid || c.companyUuid === companyUuid)
  const own = new Set(all.filter((c) => c.companyUuid).map((c) => c.code))
  return all.filter((c) => c.companyUuid || !own.has(c.code))
}
export const leaveTypesFor = (companyUuid: string): LeaveType[] =>
  live(store.db.leaveTypes).filter((t) => !t.companyUuid || t.companyUuid === companyUuid)

/** O dönemin satırları: ayda en az bir gün çalışan; kilitli dönemde gönderim anındaki liste */
export function periodEmployees(p: TimesheetPeriod): Employee[] {
  if (p.employeeUuids) return p.employeeUuids.flatMap((u) => store.db.employees.find((e) => e.uuid === u) ?? [])
  const a = monthStart(p.year, p.month)
  const b = monthEnd(p.year, p.month)
  return live(store.db.employees).filter((e) => e.companyUuid === p.companyUuid && e.employmentStartDate <= b && (!e.exitDate || e.exitDate >= a))
}

const key = (employeeUuid: string, date: ISODate) => `${employeeUuid}|${date}`
export function dayIndex(periodUuid: string) {
  const map = new Map<string, TimesheetDay>()
  for (const d of store.db.days) if (d.periodUuid === periodUuid) map.set(key(d.employeeUuid, d.date), d)
  return {
    get: (e: string, d: ISODate) => map.get(key(e, d)),
    code: (e: string, d: ISODate) => map.get(key(e, d))?.code ?? null,
    set(e: string, date: ISODate, patch: Partial<TimesheetDay>) {
      const cur = map.get(key(e, date))
      if (cur) return touch(cur, patch)
      const x: TimesheetDay = { ...base(), periodUuid, employeeUuid: e, date, code: null, overtimeHours: 0, note: '', ...patch }
      store.db.days.push(x)
      map.set(key(e, date), x)
      return x
    },
  }
}
export type DayIndex = ReturnType<typeof dayIndex>

const periodsOf = (companyUuid: string, a: ISODate, b: ISODate) =>
  live(store.db.periods).filter((p) => p.companyUuid === companyUuid && monthStart(p.year, p.month) <= b && monthEnd(p.year, p.month) >= a)

/** İzin kaydının o güne yazdığı kod */
export function leaveCodeOn(employeeUuid: string, date: ISODate): string | null {
  if (!isLeaveWritable(date, null)) return null
  const r = live(store.db.leaves).find((l) => l.employeeUuid === employeeUuid && l.startDate <= date && l.endDate >= date)
  return (r && store.db.leaveTypes.find((t) => t.uuid === r.leaveTypeUuid)?.attendanceCode) ?? null
}

export interface LockedPeriod { year: number; month: number; companyUuid: string }

/** §6.4/1 — izin → puantaj. Kilitli dönemlere dokunmaz, onları döndürür. */
export function writeLeaveToGrid(e: Employee, l: Pick<LeaveRecord, 'startDate' | 'endDate'>, code: string, mode: 'apply' | 'revert'): LockedPeriod[] {
  const locked: LockedPeriod[] = []
  for (const p of periodsOf(e.companyUuid, l.startDate, l.endDate)) {
    if (p.status !== 'DRAFT') {
      locked.push({ year: p.year, month: p.month, companyUuid: p.companyUuid })
      continue
    }
    const idx = dayIndex(p.uuid)
    for (const d of monthDays(p.year, p.month)) {
      if (d < l.startDate || d > l.endDate || d < e.employmentStartDate || (e.exitDate && d > e.exitDate)) continue
      const cur = idx.code(e.uuid, d)
      if (mode === 'apply') {
        if (!isLeaveWritable(d, cur)) continue
        if (cur !== code) idx.set(e.uuid, d, { code, prevCode: idx.get(e.uuid, d)?.prevCode ?? cur, flags: [] })
      } else if (cur === code) idx.set(e.uuid, d, { code: idx.get(e.uuid, d)?.prevCode ?? null, prevCode: null })
    }
  }
  return locked
}

/** Çıkış tarihinden sonraki günler Ç; çıkış geri alınırsa temizlenir. */
export function syncExitCodes(e: Employee) {
  for (const p of live(store.db.periods)) {
    if (p.companyUuid !== e.companyUuid || p.status !== 'DRAFT') continue
    if (!periodEmployees(p).some((x) => x.uuid === e.uuid)) continue
    const idx = dayIndex(p.uuid)
    for (const d of monthDays(p.year, p.month)) {
      const cur = idx.code(e.uuid, d)
      if (e.exitDate && d > e.exitDate) {
        if (cur !== 'Ç') idx.set(e.uuid, d, { code: 'Ç', prevCode: null, flags: [] })
      } else if (cur === 'Ç' && d !== e.exitDate) idx.set(e.uuid, d, { code: null })
    }
  }
}

/** Yeni açılan döneme bilinen kodları (izin, çıkış) yazar. */
export function prefillPeriod(p: TimesheetPeriod) {
  const idx = dayIndex(p.uuid)
  for (const e of periodEmployees(p))
    for (const d of monthDays(p.year, p.month)) {
      if (d < e.employmentStartDate) continue
      const code = e.exitDate && d > e.exitDate ? 'Ç' : leaveCodeOn(e.uuid, d)
      if (code) idx.set(e.uuid, d, { code })
    }
}

/**
 * §6.4/2 — puantaj → izin. Çalışanın bu aydaki izin kayıtlarını ızgaradan yeniden türetir.
 * Ay sınırını aşan kayıtların ay dışındaki kısmı korunur; bitişikse tek kayıt olarak birleşir.
 */
export function rederiveLeaves(p: TimesheetPeriod, e: Employee, idx: DayIndex) {
  const ms = monthStart(p.year, p.month)
  const me = monthEnd(p.year, p.month)
  const types = leaveTypesFor(e.companyUuid)
  const typeByUuid = new Map(store.db.leaveTypes.map((t) => [t.uuid, t]))
  const codeOf = (d: ISODate) => idx.code(e.uuid, d)
  const existing = live(store.db.leaves).filter((l) => l.employeeUuid === e.uuid && l.startDate <= me && l.endDate >= ms)
  const runs = deriveLeaveRuns(monthDays(p.year, p.month), codeOf, new Set(types.map((t) => t.attendanceCode)))

  type Draft = { leaveTypeUuid: string; startDate: ISODate; endDate: ISODate; note: string; reuse?: LeaveRecord }
  const drafts: Draft[] = runs.map((r) => {
    const hit = existing.find((l) => typeByUuid.get(l.leaveTypeUuid)?.attendanceCode === r.code && l.startDate <= r.end && l.endDate >= r.start)
    const type = hit?.leaveTypeUuid ?? (types.find((t) => t.attendanceCode === r.code) as LeaveType).uuid
    return { leaveTypeUuid: type, startDate: r.start, endDate: r.end, note: hit?.note ?? '' }
  })
  for (const l of existing) {
    if (l.startDate < ms) {
      const left: Draft = { leaveTypeUuid: l.leaveTypeUuid, startDate: l.startDate, endDate: addDays(ms, -1), note: l.note }
      const first = drafts.find((d) => d.leaveTypeUuid === l.leaveTypeUuid && d.startDate >= ms && onlyRestBetween(addDays(ms, -1), d.startDate, codeOf))
      if (first) first.startDate = l.startDate
      else drafts.push(left)
    }
    if (l.endDate > me) {
      const last = drafts.find((d) => d.leaveTypeUuid === l.leaveTypeUuid && d.endDate <= me && d.endDate >= ms && onlyRestBetween(d.endDate, addDays(me, 1), codeOf))
      if (last) last.endDate = l.endDate
      else drafts.push({ leaveTypeUuid: l.leaveTypeUuid, startDate: addDays(me, 1), endDate: l.endDate, note: l.note })
    }
  }
  // Kimliği koru: örtüşen eski kayıt güncellenir, kalanlar silinir
  const pool = [...existing]
  for (const d of drafts) {
    const i = pool.findIndex((l) => l.leaveTypeUuid === d.leaveTypeUuid && l.startDate <= d.endDate && l.endDate >= d.startDate)
    const patch = { leaveTypeUuid: d.leaveTypeUuid, startDate: d.startDate, endDate: d.endDate, note: d.note, days: leaveWorkDays(d.startDate, d.endDate) }
    if (i >= 0) touch(pool.splice(i, 1)[0], patch)
    else if (patch.days > 0) store.db.leaves.push({ ...base(), employeeUuid: e.uuid, ...patch })
  }
  for (const l of pool) touch(l, { deletedAt: new Date().toISOString() })
}
