import { base, files, live, store, touch, uid } from '../db'
import { ApiError, byTr, companyName, type Ctx, find, mutation, query } from '../http'
import { fullYears, monthEnd, monthStart, shiftMonth, today } from '../rules/dates'
import { birthdayInfo, probationInfo } from '../rules/leave'
import { nameKey, normalizeText } from '../rules/pdks'
import type { Compensation, DocumentType, Employee } from '../types'
import { syncExitCodes } from './leave-sync'

export type EmployeeInput = Omit<Employee, 'uuid' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'status'> & { netSalary?: number | null }

/** Güncel aylık net maaş; `at` verilirse o tarihte geçerli olan kayıt. */
export function monthlyNet(employeeUuid: string, at?: string): number | null {
  const list = live(store.db.compensations)
    .filter((c) => c.employeeUuid === employeeUuid && c.payPeriod === 'MONTHLY' && !c.gross && c.currency === 'TRY')
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
  if (at) return (list.find((c) => c.effectiveDate <= at) ?? list.at(-1))?.amount ?? null
  return (list.find((c) => c.isActive) ?? null)?.amount ?? null
}

const row = (c: Ctx, e: Employee) => ({
  ...e,
  fullName: `${e.firstName} ${e.lastName}`,
  companyName: companyName(e.companyUuid),
  jobTitle: store.db.jobDescriptions.find((j) => j.uuid === e.jobDescriptionUuid && !j.deletedAt)?.title ?? '',
  serviceYears: fullYears(e.employmentStartDate, e.exitDate || today()),
  netSalary: c.can('compensations:list', e.companyUuid) ? monthlyNet(e.uuid) : null,
})
export type EmployeeRow = ReturnType<typeof row>

const scoped = (c: Ctx, companyUuid?: string, perm = 'employees:list') => {
  const s = c.scope(perm, companyUuid)
  return live(store.db.employees).filter((e) => s.has(e.companyUuid))
}

function validate(i: EmployeeInput, selfUuid?: string) {
  if (i.exitDate && i.exitDate < i.employmentStartDate) throw new ApiError('Çıkış tarihi işe giriş tarihinden önce olamaz.')
  if (i.contractType === 'DEFINITE' && !i.contractEndDate) throw new ApiError('Belirli süreli sözleşmede bitiş tarihi zorunludur.')
  const others = live(store.db.employees).filter((e) => e.uuid !== selfUuid && e.companyUuid === i.companyUuid && e.status === 'ACTIVE')
  if (i.pdksCardNo && others.some((e) => e.pdksCardNo === i.pdksCardNo)) throw new ApiError('Bu PDKS kart numarası şirkette başka bir çalışanda kayıtlı.')
  if (i.tckn && others.some((e) => e.tckn === i.tckn)) throw new ApiError('Bu T.C. kimlik numarası şirkette başka bir çalışanda kayıtlı.')
}

function insertCompensation(employeeUuid: string, i: Omit<Compensation, 'uuid' | 'createdAt' | 'updatedAt' | 'employeeUuid' | 'deletedAt'>) {
  if (i.isActive) for (const c of store.db.compensations) if (c.employeeUuid === employeeUuid && c.isActive) touch(c, { isActive: false })
  const x: Compensation = { ...base(), employeeUuid, ...i }
  store.db.compensations.push(x)
  return x
}

export function createEmployeeRecord(i: EmployeeInput): Employee {
  validate(i)
  const { netSalary, ...data } = i
  const e: Employee = { ...base(), ...data, status: i.exitDate && i.exitDate < today() ? 'LEFT' : 'ACTIVE' }
  store.db.employees.push(e)
  if (netSalary)
    insertCompensation(e.uuid, { amount: netSalary, currency: 'TRY', payPeriod: 'MONTHLY', gross: false, effectiveDate: i.employmentStartDate, isActive: true, comment: 'İşe giriş maaşı' })
  syncExitCodes(e)
  return e
}

export const employees = {
  list: query((c, p: { companyUuid?: string; status?: 'ACTIVE' | 'LEFT' } = {}) =>
    scoped(c, p.companyUuid).filter((e) => !p.status || e.status === p.status).map((e) => row(c, e)).sort(byTr((e) => e.fullName))),
  get: query((c, uuid: string) => {
    const e = find(store.db.employees, uuid, 'Çalışan')
    c.require('employees:view', e.companyUuid)
    return row(c, e)
  }),
  create: mutation('Çalışan oluşturma', (c, i: EmployeeInput) => {
    c.require('employees:create', i.companyUuid)
    return createEmployeeRecord(i).uuid
  }),
  update: mutation('Çalışan güncelleme', (c, uuid: string, i: EmployeeInput) => {
    const e = find(store.db.employees, uuid, 'Çalışan')
    c.require('employees:update', e.companyUuid)
    c.require('employees:update', i.companyUuid)
    validate(i, uuid)
    const { netSalary, ...data } = i
    touch(e, { ...data, status: i.exitDate && i.exitDate < today() ? 'LEFT' : 'ACTIVE' })
    if (netSalary && netSalary !== monthlyNet(uuid) && c.can('compensations:create', e.companyUuid))
      insertCompensation(uuid, { amount: netSalary, currency: 'TRY', payPeriod: 'MONTHLY', gross: false, effectiveDate: today(), isActive: true, comment: 'Çalışan kartından güncellendi' })
    syncExitCodes(e)
    return uuid
  }),
  remove: mutation('Çalışan silme', (c, uuid: string) => {
    const e = find(store.db.employees, uuid, 'Çalışan')
    c.require('employees:delete', e.companyUuid)
    touch(e, { deletedAt: new Date().toISOString() })
  }),

  statistics: query((c, p: { companyUuid?: string } = {}) => {
    const list = scoped(c, p.companyUuid)
    const t = today()
    const [y, m] = t.split('-').map(Number)
    const between = (d: string, a: string, b: string) => !!d && d >= a && d <= b
    const ms = monthStart(y, m)
    const me = monthEnd(y, m)
    const active = list.filter((e) => e.status === 'ACTIVE')
    const seesPay = c.can('compensations:list')
    return {
      active: active.length,
      joined: list.filter((e) => between(e.employmentStartDate, ms, me)).length,
      left: list.filter((e) => between(e.exitDate, ms, me)).length,
      byCompany: [...c.scope('employees:list', p.companyUuid)].map((u) => {
        const own = active.filter((e) => e.companyUuid === u)
        return { companyUuid: u, name: companyName(u), count: own.length, salary: seesPay ? own.reduce((s, e) => s + (monthlyNet(e.uuid) ?? 0), 0) : 0 }
      }),
      totalSalary: seesPay ? active.reduce((s, e) => s + (monthlyNet(e.uuid) ?? 0), 0) : 0,
      trend: Array.from({ length: 6 }, (_, i) => {
        const k = shiftMonth(y, m, i - 5)
        const a = monthStart(k.year, k.month)
        const b = monthEnd(k.year, k.month)
        return { ...k, joined: list.filter((e) => between(e.employmentStartDate, a, b)).length, left: list.filter((e) => between(e.exitDate, a, b)).length }
      }),
    }
  }),
  birthdays: query((c, p: { companyUuid?: string } = {}) =>
    scoped(c, p.companyUuid).filter((e) => e.status === 'ACTIVE' && e.birthDate).map((e) => ({
      uuid: e.uuid, fullName: `${e.firstName} ${e.lastName}`, companyName: companyName(e.companyUuid), position: e.position, birthDate: e.birthDate,
      ...birthdayInfo(e.birthDate, today()),
    })).sort((a, b) => a.daysLeft - b.daysLeft)),
  probation: query((c, p: { companyUuid?: string } = {}) =>
    scoped(c, p.companyUuid).filter((e) => e.status === 'ACTIVE').map((e) => ({
      uuid: e.uuid, fullName: `${e.firstName} ${e.lastName}`, companyName: companyName(e.companyUuid), position: e.position,
      employmentStartDate: e.employmentStartDate, probationMonths: e.probationMonths,
      ...probationInfo(e.employmentStartDate, e.probationMonths, today()),
    })).sort((a, b) => (a.daysToSix <= 0 ? 1e6 - a.daysToSix : a.daysToSix) - (b.daysToSix <= 0 ? 1e6 - b.daysToSix : b.daysToSix))),

  importPreview: query((c, rows: ImportRow[]) => {
    const companies = c.scope('employees:create')
    return buildImport(rows, companies)
  }),
  importApply: mutation('Toplu çalışan aktarımı', (c, rows: ImportRow[]) => {
    const prepared = buildImport(rows, c.scope('employees:create')).filter((r) => r.status === 'new')
    for (const r of prepared) createEmployeeRecord(r.input!)
    return prepared.length
  }),
}

export interface ImportRow {
  line: number
  fullName: string
  company: string
  position: string
  department: string
  startDate: string
  birthDate: string
  phone: string
  tckn: string
  iban: string
  netSalary: number | null
  pdksCardNo: string
  errors: string[]
}
export interface ImportPreviewRow extends ImportRow {
  status: 'new' | 'duplicate' | 'error'
  message: string
  companyName: string
  jobTitle: string
  input?: EmployeeInput
}

function buildImport(rows: ImportRow[], allowed: Set<string>): ImportPreviewRow[] {
  const companies = live(store.db.companies).filter((x) => allowed.has(x.uuid))
  const seen = new Set<string>()
  const cards = new Set<string>()
  return rows.map((r) => {
    const errors = [...r.errors]
    const key = normalizeText(r.company)
    const company = key
      ? companies.find((x) => [x.name, x.legalName, x.brand].some((n) => normalizeText(n) === key)) ??
        companies.find((x) => normalizeText(x.name).includes(key) || key.includes(normalizeText(x.name)))
      : companies.length === 1 ? companies[0] : undefined
    if (!company) errors.push(r.company ? `Şirket bulunamadı: ${r.company}` : 'Şirket/şube boş')
    const parts = r.fullName.trim().split(/\s+/)
    if (parts.length < 2) errors.push('Ad ve soyad gerekli')
    if (!r.startDate) errors.push('İşe giriş tarihi okunamadı')
    if (r.tckn && !/^\d{11}$/.test(r.tckn)) errors.push('T.C. kimlik no 11 hane olmalı')
    const jd = live(store.db.jobDescriptions).find((j) => (!j.companyUuid || j.companyUuid === company?.uuid) && normalizeText(j.title) === normalizeText(r.position) && r.position)
    const out = { ...r, companyName: company?.name ?? r.company, jobTitle: jd?.title ?? '' }
    if (errors.length || !company) return { ...out, errors, status: 'error' as const, message: errors.join(' · ') }
    const id = `${company.uuid}|${nameKey(r.fullName)}`
    const existing = live(store.db.employees).filter((e) => e.companyUuid === company.uuid)
    if (seen.has(id) || existing.some((e) => nameKey(`${e.firstName} ${e.lastName}`) === nameKey(r.fullName) || (r.tckn && e.tckn === r.tckn)))
      return { ...out, status: 'duplicate' as const, message: seen.has(id) ? 'Dosyada tekrar ediyor' : 'Sistemde kayıtlı' }
    const card = `${company.uuid}|${r.pdksCardNo}`
    if (r.pdksCardNo && (cards.has(card) || existing.some((e) => e.status === 'ACTIVE' && e.pdksCardNo === r.pdksCardNo)))
      return { ...out, status: 'error' as const, message: 'PDKS kart no başka çalışanda kayıtlı' }
    seen.add(id)
    cards.add(card)
    const input: EmployeeInput = {
      ...blankEmployee(), companyUuid: company.uuid, firstName: parts.slice(0, -1).join(' '), lastName: parts.at(-1)!,
      position: r.position, department: r.department, employmentStartDate: r.startDate, birthDate: r.birthDate, phone: r.phone,
      tckn: r.tckn, iban: r.iban.replace(/\s/g, '').toUpperCase(), pdksCardNo: r.pdksCardNo, jobDescriptionUuid: jd?.uuid ?? '', netSalary: r.netSalary,
    }
    return { ...out, status: 'new' as const, message: 'Eklenecek', input }
  })
}

export const blankEmployee = (): EmployeeInput => ({
  companyUuid: '', firstName: '', lastName: '', tckn: '', birthDate: '', gender: 'UNSPECIFIED', phone: '', email: '', address: '',
  education: '', maritalStatus: 'UNSPECIFIED', bloodType: '', militaryService: '', position: '', department: '', employmentStartDate: '',
  contractType: 'INDEFINITE', contractEndDate: '', employmentType: 'FULLTIME', exitDate: '', exitReason: '', iban: '', pdksCardNo: '',
  isRetired: false, hasBes: false, hasEnforcement: false, probationMonths: 2, jobDescriptionUuid: '', notes: '', netSalary: null,
})

const ownerCompany = (employeeUuid: string) => find(store.db.employees, employeeUuid, 'Çalışan').companyUuid

export const compensations = {
  list: query((c, employeeUuid: string) => {
    c.require('compensations:list', ownerCompany(employeeUuid))
    return live(store.db.compensations).filter((x) => x.employeeUuid === employeeUuid).sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
  }),
  create: mutation('Maaş kaydı ekleme', (c, employeeUuid: string, i: Parameters<typeof insertCompensation>[1]) => {
    c.require('compensations:create', ownerCompany(employeeUuid))
    return insertCompensation(employeeUuid, i).uuid
  }),
  update: mutation('Maaş kaydı güncelleme', (c, uuid: string, i: Parameters<typeof insertCompensation>[1]) => {
    const x = find(store.db.compensations, uuid)
    c.require('compensations:update', ownerCompany(x.employeeUuid))
    if (i.isActive) for (const o of store.db.compensations) if (o.employeeUuid === x.employeeUuid && o.uuid !== uuid && o.isActive) touch(o, { isActive: false })
    touch(x, i)
  }),
  remove: mutation('Maaş kaydı silme', (c, uuid: string) => {
    const x = find(store.db.compensations, uuid)
    c.require('compensations:delete', ownerCompany(x.employeeUuid))
    touch(x, { deletedAt: new Date().toISOString(), isActive: false })
  }),
}

export const employeeDocuments = {
  list: query((c, employeeUuid: string) => {
    c.require('employee-documents:list', ownerCompany(employeeUuid))
    return live(store.db.documents).filter((d) => d.employeeUuid === employeeUuid)
  }),
  create: mutation('Özlük evrakı yükleme', async (c, i: { employeeUuid: string; type: DocumentType; title: string; retentionUntil: string; file: File }) => {
    c.require('employee-documents:create', ownerCompany(i.employeeUuid))
    if (i.file.size > 10 * 1024 * 1024) throw new ApiError('Dosya 10 MB sınırını aşıyor.')
    const uuid = uid()
    await files.put(uuid, i.file)
    store.db.documents.push({
      ...base(), uuid, employeeUuid: i.employeeUuid, type: i.type, title: i.title, retentionUntil: i.retentionUntil,
      fileName: i.file.name, fileSize: i.file.size, mimeType: i.file.type,
    })
  }),
  content: query(async (c, uuid: string) => {
    const d = find(store.db.documents, uuid, 'Evrak')
    c.require('employee-documents:list', ownerCompany(d.employeeUuid))
    const b = await files.get(uuid)
    if (!b) throw new ApiError('Dosya içeriği bulunamadı.', 404)
    return b
  }),
  remove: mutation('Özlük evrakı silme', async (c, uuid: string) => {
    const d = find(store.db.documents, uuid, 'Evrak')
    c.require('employee-documents:delete', ownerCompany(d.employeeUuid))
    touch(d, { deletedAt: new Date().toISOString() })
    await files.remove(uuid)
  }),
}
