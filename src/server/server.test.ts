import { beforeEach, describe, expect, it } from 'vitest'
import { store } from './db'
import { sessionStore } from './http'
import { api } from './index'
import { DEMO_PASSWORD, seed } from './seed'
import { isLeaveWritable } from './rules/leave'
import { monthDays } from './rules/dates'

const login = (u: string) => api.auth.login(`${u}@ornek.test`, DEMO_PASSWORD)
const company = (name: string) => store.db.companies.find((c) => c.name === name)!.uuid
const draft = () => store.db.periods.find((p) => p.status === 'DRAFT')!

beforeEach(async () => {
  await seed()
  sessionStore.set(null)
})

describe('yetki', () => {
  it('oturumsuz istek reddedilir', async () => {
    await expect(api.employees.list()).rejects.toThrow('Oturum')
  })
  it('İK yalnızca kendi şirketini görür', async () => {
    await login('ik')
    const list = await api.employees.list()
    expect(new Set(list.map((e) => e.companyUuid))).toEqual(new Set([company('Merkez Şube')]))
    await expect(api.timesheets.create({ companyUuid: company('Şube A'), year: 2030, month: 1 })).rejects.toThrow('yetkiniz')
    await expect(api.payments.list()).rejects.toThrow('yetkiniz')
  })
  it('muhasebe çalışan yazamaz, müşavir taslak göremez', async () => {
    await login('muhasebe')
    const e = (await api.employees.list())[0]
    expect(e.netSalary).toBeGreaterThan(0)
    await expect(api.employees.remove(e.uuid)).rejects.toThrow('yetkiniz')
    await login('musavir')
    expect((await api.timesheets.list()).some((p) => p.status === 'DRAFT')).toBe(false)
    await expect(api.timesheets.get(draft().uuid)).rejects.toThrow('yetkiniz')
    await expect(api.employees.list()).rejects.toThrow('yetkiniz')
  })
})

describe('puantaj durum makinesi', () => {
  it('gönder → kilit → teslim al → tamamla', async () => {
    await login('ik.coklu')
    const p = draft()
    const row = (await api.timesheets.get(p.uuid)).employees[0]
    const date = monthDays(p.year, p.month)[27]
    const before = store.db.mailLogs.length
    await api.timesheets.sendToAdvisor(p.uuid)
    expect(store.db.mailLogs.length).toBe(before + 1)
    await expect(api.timesheets.saveDays(p.uuid, [{ employeeUuid: row.uuid, date, code: 'N' }])).rejects.toThrow('önce düzenlemeye açın')
    await expect(api.timesheets.remove(p.uuid)).rejects.toThrow('taslak')
    await login('musavir')
    await api.timesheets.receive(p.uuid)
    await api.timesheets.complete(p.uuid, 'ok')
    await login('ik.coklu')
    await expect(api.timesheets.reopen(p.uuid)).rejects.toThrow('açılamaz')
  })
  it('aynı ay iki kez açılamaz; hata değişiklikleri geri alır', async () => {
    await login('ik.coklu')
    const p = draft()
    await expect(api.timesheets.create(p)).rejects.toThrow('zaten')
    const row = (await api.timesheets.get(p.uuid)).employees[0]
    const d = monthDays(p.year, p.month)
    const snap = JSON.stringify(store.db.days)
    await expect(api.timesheets.saveDays(p.uuid, [{ employeeUuid: row.uuid, date: d[0], code: 'M' }, { employeeUuid: row.uuid, date: d[1], code: 'XX' }])).rejects.toThrow('Geçersiz')
    expect(JSON.stringify(store.db.days)).toBe(snap)
  })
})

describe('izin ↔ puantaj senkronu', () => {
  const setup = async () => {
    await login('ik.coklu')
    const p = draft()
    const g = await api.timesheets.get(p.uuid)
    const busy = new Set(store.db.leaves.filter((l) => !l.deletedAt).map((l) => l.employeeUuid))
    const e = g.employees.find((x) => !busy.has(x.uuid) && !x.exitDate && x.startDate < monthDays(p.year, p.month)[0])!
    const days = monthDays(p.year, p.month)
    await api.timesheets.saveDays(p.uuid, days.map((date) => ({ employeeUuid: e.uuid, date, code: isLeaveWritable(date, null) ? 'N' : 'H' })))
    const code = (d: string) => store.db.days.find((x) => x.periodUuid === p.uuid && x.employeeUuid === e.uuid && x.date === d)?.code ?? null
    const recs = () => store.db.leaves.filter((l) => !l.deletedAt && l.employeeUuid === e.uuid)
    const type = store.db.leaveTypes.find((t) => t.attendanceCode === 'Yİ')!.uuid
    return { p, e, days, code, recs, type }
  }
  it('izin eklenince yazılır, silinince geri alınır', async () => {
    const { e, days, code, type } = await setup()
    const r = await api.leaves.create({ employeeUuid: e.uuid, leaveTypeUuid: type, startDate: days[4], endDate: days[13], note: '' })
    expect(r.lockedPeriods).toEqual([])
    for (const d of days.slice(4, 14)) expect(code(d)).toBe(isLeaveWritable(d, null) ? 'Yİ' : 'H')
    await api.leaves.remove(r.uuid)
    for (const d of days.slice(4, 14)) expect(code(d)).toBe(isLeaveWritable(d, null) ? 'N' : 'H')
  })
  it('kilitli dönem bildirilir', async () => {
    const { p, e, days, code, type } = await setup()
    await api.timesheets.sendToAdvisor(p.uuid)
    const r = await api.leaves.create({ employeeUuid: e.uuid, leaveTypeUuid: type, startDate: days[4], endDate: days[5], note: '' })
    expect(r.lockedPeriods).toMatchObject([{ year: p.year, month: p.month }])
    expect(code(days[4])).not.toBe('Yİ')
  })
  it('boyama izni türetir, ortadan silmek kaydı böler', async () => {
    const { p, e, days, recs } = await setup()
    const block = days.slice(0, 14).filter((d) => isLeaveWritable(d, null))
    await api.timesheets.saveDays(p.uuid, block.map((date) => ({ employeeUuid: e.uuid, date, code: 'Yİ' })))
    expect(recs()).toMatchObject([{ startDate: block[0], endDate: block.at(-1), days: block.length }])
    await api.timesheets.saveDays(p.uuid, [{ employeeUuid: e.uuid, date: block[5], code: 'N' }])
    expect(recs()).toHaveLength(2)
    expect(recs().reduce((s, l) => s + l.days, 0)).toBe(block.length - 1)
  })
})

describe('maaş ve ödeme', () => {
  it('ödeme üretimi idempotenttir, ödenmişe dokunmaz', async () => {
    await login('ik.coklu')
    const p = store.db.periods.find((x) => x.companyUuid === company('Şube B') && x.status === 'RECEIVED_BY_ADVISOR')!
    const a = await api.payroll.generatePayments(p.uuid)
    expect(a.created).toBeGreaterThan(0)
    const n = store.db.payments.length
    const paid = store.db.payments.find((x) => x.sourcePeriodUuid === p.uuid)!
    paid.status = 'PAID'
    const amount = paid.amount
    await api.payroll.updateEntry(p.uuid, paid.employeeUuid, { advance: 1000 })
    const b = await api.payroll.generatePayments(p.uuid)
    expect(b.created).toBe(0)
    expect(b.updated).toBe(a.created - 1)
    expect(store.db.payments.length).toBe(n)
    expect(store.db.payments.find((x) => x.uuid === paid.uuid)!.amount).toBe(amount)
  })
  it('çıkış tarihi taslak puantaja Ç yazar ve geri alınır', async () => {
    await login('ik.coklu')
    const p = draft()
    const row = (await api.employees.list({ companyUuid: p.companyUuid, status: 'ACTIVE' })).find((e) => e.employmentStartDate < monthDays(p.year, p.month)[0])!
    const { uuid, createdAt, updatedAt, deletedAt, status, fullName, companyName, jobTitle, serviceYears, ...input } = row
    void [createdAt, updatedAt, deletedAt, status, fullName, companyName, jobTitle, serviceYears]
    const days = monthDays(p.year, p.month)
    const code = (d: string) => store.db.days.find((x) => x.periodUuid === p.uuid && x.employeeUuid === uuid && x.date === d)?.code ?? null
    await api.employees.update(uuid, { ...input, exitDate: days[9], exitReason: 'x' })
    expect(code(days[10])).toBe('Ç')
    await api.employees.update(uuid, { ...input, exitDate: '' })
    expect(code(days[10])).toBeNull()
  })
})
