import { base, live, nowISO, store, touch } from '../db'
import { ApiError, byTr, companyName, type Ctx, employeeName, find, mutation, query } from '../http'
import { isSunday, monthDays, monthEnd, monthStart, today } from '../rules/dates'
import { holidayName, isHoliday } from '../rules/holidays'
import { groupPeople, matchPerson, nameKey, type PdksRow, suggestDays } from '../rules/pdks'
import type { ISODate, TimesheetDay, TimesheetPeriod } from '../types'
import { codesFor, dayIndex, leaveCodeOn, leaveTypesFor, periodEmployees, prefillPeriod, rederiveLeaves } from './leave-sync'
import { sendMail } from './mail'
import { pinPayrollEntries } from './payroll'

const LOCKED = 'Puantaj mali müşavire gönderilmiş; önce düzenlemeye açın.'

/** Mali müşavir taslakları göremez */
export const canSeePeriod = (c: Ctx, p: TimesheetPeriod) =>
  c.can('timesheets:list', p.companyUuid) && (p.status !== 'DRAFT' || c.can('employees:list', p.companyUuid))

export function getPeriod(c: Ctx, uuid: string) {
  const p = find(store.db.periods, uuid, 'Puantaj')
  if (!canSeePeriod(c, p)) throw new ApiError('Bu puantajı görme yetkiniz yok.', 403)
  return p
}

function stats(p: TimesheetPeriod) {
  const emps = periodEmployees(p)
  const codes = new Map(codesFor(p.companyUuid).map((x) => [x.code, x]))
  const idx = dayIndex(p.uuid)
  const r = { employeeCount: emps.length, worked: 0, leave: 0, reported: 0, empty: 0, total: 0, overtime: 0, flagged: 0, fill: 0 }
  for (const e of emps)
    for (const d of monthDays(p.year, p.month)) {
      if (d < e.employmentStartDate) continue
      r.total++
      const x = idx.get(e.uuid, d)
      r.overtime += x?.overtimeHours ?? 0
      if (x?.flags?.length) r.flagged++
      if (!x?.code) {
        r.empty++
        continue
      }
      const eff = codes.get(x.code)?.effect
      if (eff === 'WORKED' || eff === 'EXTRA_PAYMENT') r.worked++
      else if (eff === 'PAID_LEAVE' || eff === 'UNPAID_LEAVE') r.leave++
      else if (eff === 'REPORTED') r.reported++
    }
  r.fill = r.total ? Math.round(((r.total - r.empty) / r.total) * 1000) / 10 : 0
  return r
}

const summary = (p: TimesheetPeriod) => ({ ...p, companyName: companyName(p.companyUuid), stats: stats(p) })
export type PeriodSummary = ReturnType<typeof summary>

function createPeriod(companyUuid: string, year: number, month: number) {
  if (live(store.db.periods).some((p) => p.companyUuid === companyUuid && p.year === year && p.month === month))
    throw new ApiError('Bu şirket için bu ayın puantajı zaten açılmış.', 409)
  const p: TimesheetPeriod = { ...base(), companyUuid, year, month, status: 'DRAFT' }
  store.db.periods.push(p)
  prefillPeriod(p)
  return p
}

export interface CellChange { employeeUuid: string; date: ISODate; code?: string | null; overtimeHours?: number; note?: string; flags?: TimesheetDay['flags'] }

function writeCells(p: TimesheetPeriod, changes: CellChange[]) {
  const idx = dayIndex(p.uuid)
  const emps = new Map(periodEmployees(p).map((e) => [e.uuid, e]))
  const valid = new Set(codesFor(p.companyUuid).filter((x) => x.isActive).map((x) => x.code))
  const leaveCodes = new Set(leaveTypesFor(p.companyUuid).map((t) => t.attendanceCode))
  const a = monthStart(p.year, p.month)
  const b = monthEnd(p.year, p.month)
  const affected = new Set<string>()
  for (const ch of changes) {
    const e = emps.get(ch.employeeUuid)
    if (!e || ch.date < a || ch.date > b) throw new ApiError('Hücre bu döneme ait değil.')
    const cur = idx.code(ch.employeeUuid, ch.date)
    if (ch.code && ch.code !== cur && !valid.has(ch.code)) throw new ApiError(`Geçersiz devam kodu: ${ch.code}`)
    if (ch.overtimeHours !== undefined && (ch.overtimeHours < 0 || ch.overtimeHours > 24)) throw new ApiError('Fazla mesai 0–24 saat olmalı.')
    const patch: Partial<TimesheetDay> = {}
    if (ch.code !== undefined) {
      patch.code = ch.code || null
      patch.flags = ch.flags ?? []
      if (patch.code !== cur) {
        patch.prevCode = null
        if ((cur && leaveCodes.has(cur)) || (patch.code && leaveCodes.has(patch.code))) affected.add(ch.employeeUuid)
      }
    } else if (ch.flags) patch.flags = ch.flags
    if (ch.overtimeHours !== undefined) patch.overtimeHours = ch.overtimeHours
    if (ch.note !== undefined) patch.note = ch.note
    idx.set(ch.employeeUuid, ch.date, patch)
  }
  for (const u of affected) rederiveLeaves(p, emps.get(u)!, idx)
}

export const timesheets = {
  list: query((c, p: { companyUuid?: string } = {}) => {
    const s = c.scope('timesheets:list', p.companyUuid)
    return live(store.db.periods).filter((x) => s.has(x.companyUuid) && canSeePeriod(c, x)).map(summary)
      .sort((a, b) => b.year - a.year || b.month - a.month || a.companyName.localeCompare(b.companyName, 'tr'))
  }),
  statistics: query((c, p: { companyUuid?: string; year: number; month: number }) => {
    const s = c.scope('timesheets:list', p.companyUuid)
    const list = live(store.db.periods).filter((x) => s.has(x.companyUuid) && canSeePeriod(c, x))
    return {
      byStatus: { DRAFT: 0, SENT_TO_ADVISOR: 0, RECEIVED_BY_ADVISOR: 0, COMPLETED: 0, ...Object.fromEntries(Object.entries(Object.groupBy(list, (x) => x.status)).map(([k, v]) => [k, v!.length])) },
      companies: [...s].map((u) => {
        const x = list.find((q) => q.companyUuid === u && q.year === p.year && q.month === p.month)
        return { companyUuid: u, name: companyName(u), period: x ? summary(x) : null, employeeCount: live(store.db.employees).filter((e) => e.companyUuid === u && e.status === 'ACTIVE').length }
      }).sort(byTr((x) => x.name)),
    }
  }),
  get: query((c, uuid: string) => {
    const p = getPeriod(c, uuid)
    return {
      ...summary(p),
      canEdit: c.can('timesheets:update', p.companyUuid) && p.status === 'DRAFT',
      canProcess: c.can('timesheets:advisor-process', p.companyUuid),
      canSend: c.can('timesheets:send', p.companyUuid),
      canImport: c.can('timesheets:import', p.companyUuid),
      canDelete: c.can('timesheets:delete', p.companyUuid),
      codes: codesFor(p.companyUuid),
      dates: monthDays(p.year, p.month).map((d) => ({ date: d, sunday: isSunday(d), holiday: holidayName(d) ?? null })),
      employees: periodEmployees(p).map((e) => ({ uuid: e.uuid, fullName: `${e.firstName} ${e.lastName}`, position: e.position, department: e.department, startDate: e.employmentStartDate, exitDate: e.exitDate })).sort(byTr((e) => e.fullName)),
      days: store.db.days.filter((d) => d.periodUuid === uuid),
      imports: live(store.db.pdksImports).filter((i) => i.periodUuid === uuid),
    }
  }),
  create: mutation('Puantaj dönemi açma', (c, i: { companyUuid: string; year: number; month: number }) => {
    c.require('timesheets:create', i.companyUuid)
    return createPeriod(i.companyUuid, i.year, i.month).uuid
  }),
  saveDays: mutation('Puantaj hücreleri kaydetme', (c, uuid: string, changes: CellChange[]) => {
    const p = getPeriod(c, uuid)
    c.require('timesheets:update', p.companyUuid)
    if (p.status !== 'DRAFT') throw new ApiError(LOCKED, 409)
    writeCells(p, changes)
  }),
  /** Boş hücreleri iş günü N, Pazar H, resmi tatil T, giriş günü G olarak doldurur */
  fillEmpty: mutation('Boş hücreleri doldurma', (c, uuid: string) => {
    const p = getPeriod(c, uuid)
    c.require('timesheets:update', p.companyUuid)
    if (p.status !== 'DRAFT') throw new ApiError(LOCKED, 409)
    const idx = dayIndex(uuid)
    const changes: CellChange[] = []
    for (const e of periodEmployees(p))
      for (const d of monthDays(p.year, p.month)) {
        const cur = idx.get(e.uuid, d)
        // Bayraklı (ör. devamsız) boş günlere dokunma: İK karar vermeli
        if (d < e.employmentStartDate || cur?.code || cur?.flags?.length || d > today()) continue
        changes.push({ employeeUuid: e.uuid, date: d, code: leaveCodeOn(e.uuid, d) ?? (d === e.employmentStartDate ? 'G' : isHoliday(d) ? 'T' : isSunday(d) ? 'H' : 'N') })
      }
    writeCells(p, changes)
    return changes.length
  }),
  sendToAdvisor: mutation('Puantajı mali müşavire gönderme', (c, uuid: string) => {
    const p = getPeriod(c, uuid)
    c.require('timesheets:send', p.companyUuid)
    if (p.status !== 'DRAFT') throw new ApiError('Yalnızca taslak puantaj gönderilebilir.', 409)
    const co = find(store.db.companies, p.companyUuid, 'Şirket')
    const s = stats(p)
    pinPayrollEntries(p)
    const users = live(store.db.members).filter((m) => m.companyUuid === co.uuid && m.role === 'ADVISOR').flatMap((m) => live(store.db.users).find((u) => u.uuid === m.userUuid)?.email ?? [])
    const to = [...new Set([...users, co.advisorEmail].map((x) => x.trim().toLowerCase()).filter(Boolean))]
    const cc = co.advisorCc.split(',').map((x) => x.trim()).filter(Boolean)
    touch(p, { status: 'SENT_TO_ADVISOR', sentAt: nowISO(), sentByName: c.s.name, sentToEmail: to.join(', '), receivedAt: null, completedAt: null, employeeUuids: periodEmployees(p).map((e) => e.uuid) })
    const mailed = co.autoEmailAdvisor && to.length > 0
    if (mailed)
      sendMail({
        to, cc, createdByName: c.s.name, relatedType: 'TimesheetPeriod', relatedUuid: p.uuid,
        subject: `${co.name} — ${String(p.month).padStart(2, '0')}/${p.year} puantajı gönderildi`,
        body: `Merhaba,\n\n${co.legalName || co.name} için ${String(p.month).padStart(2, '0')}/${p.year} dönemi puantajı hazırdır.\n\nÇalışan sayısı: ${s.employeeCount}\nÇalışılan gün: ${s.worked}\nBoş hücre: ${s.empty}\n\nSisteme giriş yaparak puantajı teslim alabilirsiniz.\n\n${c.s.name}`,
      })
    return { to, mailed, autoEmail: co.autoEmailAdvisor }
  }),
  reopen: mutation('Puantajı düzenlemeye açma', (c, uuid: string) => {
    const p = getPeriod(c, uuid)
    c.require('timesheets:update', p.companyUuid)
    if (p.status === 'COMPLETED') throw new ApiError('Bordrosu hazırlanmış puantaj düzenlemeye açılamaz.', 409)
    if (p.status === 'DRAFT') throw new ApiError('Puantaj zaten taslak durumda.', 409)
    touch(p, { status: 'DRAFT', employeeUuids: null, receivedAt: null })
  }),
  receive: mutation('Puantajı teslim alma', (c, uuid: string) => {
    const p = getPeriod(c, uuid)
    c.require('timesheets:advisor-process', p.companyUuid)
    if (p.status !== 'SENT_TO_ADVISOR') throw new ApiError('Yalnızca gönderilmiş puantaj teslim alınabilir.', 409)
    touch(p, { status: 'RECEIVED_BY_ADVISOR', receivedAt: nowISO() })
  }),
  complete: mutation('Bordro hazırlandı', (c, uuid: string, advisorNote: string) => {
    const p = getPeriod(c, uuid)
    c.require('timesheets:advisor-process', p.companyUuid)
    if (p.status !== 'SENT_TO_ADVISOR' && p.status !== 'RECEIVED_BY_ADVISOR') throw new ApiError('Bu puantaj tamamlanamaz.', 409)
    touch(p, { status: 'COMPLETED', completedAt: nowISO(), receivedAt: p.receivedAt ?? nowISO(), advisorNote })
  }),
  remove: mutation('Puantaj silme', (c, uuid: string) => {
    const p = getPeriod(c, uuid)
    c.require('timesheets:delete', p.companyUuid)
    if (p.status !== 'DRAFT') throw new ApiError('Yalnızca taslak puantaj silinebilir.', 409)
    touch(p, { deletedAt: nowISO() })
    store.db.days = store.db.days.filter((d) => d.periodUuid !== uuid)
    store.db.payrollEntries = store.db.payrollEntries.filter((d) => d.periodUuid !== uuid)
  }),
}

export const pdksImport = {
  preview: query((c, i: { rows: PdksRow[]; timesheetUuid?: string; companyUuid?: string }) => {
    if (!i.rows.length) throw new ApiError('Raporda okunabilir satır bulunamadı.')
    const counts = new Map<string, number>()
    for (const r of i.rows) counts.set(r.date.slice(0, 7), (counts.get(r.date.slice(0, 7)) ?? 0) + 1)
    let [year, month] = [...counts].sort((a, b) => b[1] - a[1])[0][0].split('-').map(Number)
    const people = groupPeople(i.rows)
    const scope = c.scope('timesheets:import')
    let companyUuid = i.companyUuid ?? ''
    let period: TimesheetPeriod | undefined
    if (i.timesheetUuid) {
      period = getPeriod(c, i.timesheetUuid)
      companyUuid = period.companyUuid
      if (!i.rows.some((r) => r.date.startsWith(`${period!.year}-${String(period!.month).padStart(2, '0')}`)))
        throw new ApiError(`Rapor ${month}/${year} dönemine ait; seçili puantaj ${period.month}/${period.year}.`)
      year = period.year
      month = period.month
    } else {
      if (!companyUuid) {
        // En çok kişinin eşleştiği yetkili şirket
        const score = [...scope].map((u) => {
          const cands = candidates(u, year, month)
          return { u, n: people.filter((p) => matchPerson(p, cands)).length }
        }).sort((a, b) => b.n - a.n)
        if (!score[0]?.n) throw new ApiError('Rapordaki kişiler hiçbir şirketle eşleşmedi. Şirketi elle seçin.')
        companyUuid = score[0].u
      }
      period = live(store.db.periods).find((p) => p.companyUuid === companyUuid && p.year === year && p.month === month)
    }
    c.require('timesheets:import', companyUuid)
    const prefix = `${year}-${String(month).padStart(2, '0')}`
    const monthRows = i.rows.filter((r) => r.date.startsWith(prefix))
    const reportLastDate = monthRows.map((r) => r.date).sort().at(-1) ?? monthEnd(year, month)
    const cands = candidates(companyUuid, year, month)
    const result = groupPeople(monthRows).map((p) => {
      const m = matchPerson(p, cands)
      const e = m && store.db.employees.find((x) => x.uuid === m.uuid)
      return {
        key: p.key, cardNo: p.cardNo, name: p.name, rows: p.rows, matchedBy: m?.by ?? null, employeeUuid: m?.uuid ?? null,
        days: e ? suggestFor(e.uuid, p.rows, year, month, reportLastDate) : [],
      }
    })
    // Aynı çalışana iki kişi bağlanmasın
    const seen = new Set<string>()
    for (const r of result) {
      if (!r.employeeUuid) continue
      if (seen.has(r.employeeUuid)) Object.assign(r, { employeeUuid: null, matchedBy: null, days: [] })
      else seen.add(r.employeeUuid)
    }
    return {
      year, month, companyUuid, companyName: companyName(companyUuid), periodUuid: period?.uuid ?? null, periodStatus: period?.status ?? null,
      rowCount: i.rows.length, ignoredRows: i.rows.length - monthRows.length, reportLastDate, people: result, codes: codesFor(companyUuid).filter((x) => x.isActive),
      candidates: cands.map((x) => ({ uuid: x.uuid, name: x.name, pdksCardNo: x.pdksCardNo })).sort(byTr((x) => x.name)),
      missing: cands.filter((x) => !seen.has(x.uuid)).map((x) => x.name),
    }
  }),
  suggest: query((c, i: { employeeUuid: string; rows: PdksRow[]; year: number; month: number; reportLastDate: ISODate }) => {
    c.require('timesheets:import', find(store.db.employees, i.employeeUuid, 'Çalışan').companyUuid)
    return suggestFor(i.employeeUuid, i.rows, i.year, i.month, i.reportLastDate)
  }),
  apply: mutation('PDKS içe aktarma', (c, i: {
    companyUuid: string; year: number; month: number; fileName: string; rowCount: number; unmatchedCount: number
    people: Array<{ employeeUuid: string; cardNo: string; linkCard: boolean; days: Array<{ date: ISODate; code: string | null; flags: TimesheetDay['flags'] }> }>
  }) => {
    c.require('timesheets:import', i.companyUuid)
    let p = live(store.db.periods).find((x) => x.companyUuid === i.companyUuid && x.year === i.year && x.month === i.month)
    if (!p) {
      c.require('timesheets:create', i.companyUuid)
      p = createPeriod(i.companyUuid, i.year, i.month)
    }
    if (p.status !== 'DRAFT') throw new ApiError(LOCKED, 409)
    const idx = dayIndex(p.uuid)
    const rows = new Set(periodEmployees(p).map((e) => e.uuid))
    for (const person of i.people) {
      if (!rows.has(person.employeeUuid)) throw new ApiError(`${employeeName(person.employeeUuid)} bu dönemde çalışan olarak görünmüyor.`)
      // Elle bağlanan kişinin kart no'su kaydedilir; sonraki ay otomatik eşleşir
      const e = find(store.db.employees, person.employeeUuid)
      if (person.linkCard && person.cardNo && !e.pdksCardNo) touch(e, { pdksCardNo: person.cardNo })
      writeCells(p, person.days.flatMap((d): CellChange[] => {
        if (d.code) return [{ employeeUuid: person.employeeUuid, date: d.date, code: d.code, flags: d.flags }]
        // Boş öneri mevcut değeri korur; hücre de boşsa bayrak yazılır
        return d.flags?.length && !idx.code(person.employeeUuid, d.date) ? [{ employeeUuid: person.employeeUuid, date: d.date, flags: d.flags }] : []
      }))
    }
    store.db.pdksImports.push({
      ...base(), companyUuid: i.companyUuid, periodUuid: p.uuid, fileName: i.fileName, rowCount: i.rowCount, status: 'PROCESSED',
      matchedCount: i.people.length, unmatchedCount: i.unmatchedCount, importedByName: c.s.name,
    })
    return p.uuid
  }),
}

function candidates(companyUuid: string, year: number, month: number) {
  const a = monthStart(year, month)
  const b = monthEnd(year, month)
  return live(store.db.employees)
    .filter((e) => e.companyUuid === companyUuid && e.employmentStartDate <= b && (!e.exitDate || e.exitDate >= a))
    .map((e) => ({ uuid: e.uuid, name: `${e.firstName} ${e.lastName}`, pdksCardNo: e.pdksCardNo, key: nameKey(`${e.firstName} ${e.lastName}`) }))
}
function suggestFor(employeeUuid: string, rows: PdksRow[], year: number, month: number, reportLastDate: ISODate) {
  const e = find(store.db.employees, employeeUuid, 'Çalışan')
  return suggestDays({ rows, year, month, startDate: e.employmentStartDate, exitDate: e.exitDate, reportLastDate, leaveCodeOn: (d) => leaveCodeOn(employeeUuid, d) })
}
