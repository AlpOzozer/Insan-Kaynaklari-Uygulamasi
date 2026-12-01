import { joinPhone, phoneError } from '@/lib/phone'
import { isPersonName } from '@/lib/utils'
import { base, hashPassword, live, nowISO, store, touch } from '../db'
import { ApiError, buildSession, byTr, companyName, currentSession, employeeName, find, mutation, query, sessionStore } from '../http'
import { monthEnd, monthStart, round2, shiftMonth, today } from '../rules/dates'
import type { AttendanceCode, Company, CompanyBankAccount, CompanyRole, JobDescription, Payment, PaymentStatus } from '../types'

type Input<X> = Omit<X, 'uuid' | 'createdAt' | 'updatedAt' | 'deletedAt'>

export const auth = {
  session: async () => currentSession(),
  login: async (email: string, password: string) => {
    const u = live(store.db.users).find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
    if (!u || u.passwordHash !== (await hashPassword(password))) throw new ApiError('E-posta veya şifre hatalı.', 401)
    sessionStore.set(u.uuid)
    return buildSession(u)
  },
  logout: async () => sessionStore.set(null),
  updateProfile: mutation('Profil güncelleme', async (c, i: { firstName: string; lastName: string; countryCode: string; phoneNumber: string; currentPassword?: string; newPassword?: string }) => {
    const u = find(store.db.users, c.s.userUuid, 'Kullanıcı')
    if (!isPersonName(i.firstName) || !isPersonName(i.lastName)) throw new ApiError('Ad ve soyad yalnızca harflerden oluşmalı.')
    const phoneProblem = phoneError(i.countryCode, i.phoneNumber)
    if (phoneProblem) throw new ApiError(`Telefon numarası: ${phoneProblem}`)
    if (i.newPassword) {
      if (u.passwordHash !== (await hashPassword(i.currentPassword ?? ''))) throw new ApiError('Mevcut şifre hatalı.')
      touch(u, { passwordHash: await hashPassword(i.newPassword) })
    }
    touch(u, { name: `${i.firstName} ${i.lastName}`, lastName: i.lastName, phone: joinPhone(i.countryCode, i.phoneNumber) })
  }),
}

// ——— Şirket profilleri ———
export const companyProfiles = {
  list: query((c) => {
    const s = c.scope('company-profiles:list')
    return live(store.db.companies).filter((x) => s.has(x.uuid)).map((x) => ({
      ...x,
      employeeCount: live(store.db.employees).filter((e) => e.companyUuid === x.uuid && e.status === 'ACTIVE').length,
      accountCount: live(store.db.bankAccounts).filter((a) => a.companyUuid === x.uuid).length,
    })).sort(byTr((x) => x.name))
  }),
  get: query((c, uuid: string) => {
    const x = find(store.db.companies, uuid, 'Şirket')
    c.require('company-profiles:view', uuid)
    return { ...x, accounts: live(store.db.bankAccounts).filter((a) => a.companyUuid === uuid) }
  }),
  create: mutation('Şirket oluşturma', (c, i: Input<Company>) => {
    c.require('company-profiles:create')
    if (live(store.db.companies).some((x) => x.name.toLocaleLowerCase('tr') === i.name.toLocaleLowerCase('tr'))) throw new ApiError('Bu kısa adla bir şirket zaten var.', 409)
    const x: Company = { ...base(), ...i }
    store.db.companies.push(x)
    return x.uuid
  }),
  update: mutation('Şirket güncelleme', (c, uuid: string, i: Input<Company>) => {
    c.require('company-profiles:update', uuid)
    touch(find(store.db.companies, uuid, 'Şirket'), i)
    return uuid
  }),
  remove: mutation('Şirket silme', (c, uuid: string) => {
    c.require('company-profiles:delete', uuid)
    if (live(store.db.employees).some((e) => e.companyUuid === uuid)) throw new ApiError('Çalışanı olan şirket silinemez.', 409)
    touch(find(store.db.companies, uuid, 'Şirket'), { deletedAt: nowISO() })
  }),
  saveAccount: mutation('Banka hesabı kaydetme', (c, uuid: string | null, i: Input<CompanyBankAccount>) => {
    c.require('company-profiles:update', i.companyUuid)
    if (i.isDefault) for (const a of store.db.bankAccounts) if (a.companyUuid === i.companyUuid) a.isDefault = false
    if (uuid) touch(find(store.db.bankAccounts, uuid), i)
    else store.db.bankAccounts.push({ ...base(), ...i })
  }),
  removeAccount: mutation('Banka hesabı silme', (c, uuid: string) => {
    const a = find(store.db.bankAccounts, uuid)
    c.require('company-profiles:update', a.companyUuid)
    touch(a, { deletedAt: nowISO() })
  }),
  advisorAccounts: query((c, uuid: string) => {
    c.require('advisor-accounts:manage', uuid)
    return live(store.db.members).filter((m) => m.companyUuid === uuid && m.role === 'ADVISOR').flatMap((m) => {
      const u = live(store.db.users).find((x) => x.uuid === m.userUuid)
      return u ? [{ userUuid: u.uuid, name: u.name, email: u.email, companies: live(store.db.members).filter((q) => q.userUuid === u.uuid && q.role === 'ADVISOR').map((q) => companyName(q.companyUuid)) }] : []
    })
  }),
  /** §6.6 — e-posta zaten müşavir hesabıysa şifre değişmeden yalnızca bu şirkete eklenir */
  addAdvisor: mutation('Mali müşavir hesabı ekleme', async (c, uuid: string, i: { name: string; email: string; password: string }) => {
    c.require('advisor-accounts:manage', uuid)
    const email = i.email.trim().toLowerCase()
    let u = live(store.db.users).find((x) => x.email.toLowerCase() === email)
    const existing = !!u
    if (u) {
      const own = live(store.db.members).filter((m) => m.userUuid === u!.uuid)
      if (u.globalRole || own.some((m) => m.role !== 'ADVISOR')) throw new ApiError('Bu e-posta müşavir olmayan bir kullanıcıya ait.', 409)
      if (own.some((m) => m.companyUuid === uuid)) throw new ApiError('Bu müşavir zaten şirkete bağlı.', 409)
    } else {
      if (i.password.length < 8) throw new ApiError('Şifre en az 8 karakter olmalı.')
      u = { ...base(), name: i.name, email, passwordHash: await hashPassword(i.password) }
      store.db.users.push(u)
    }
    store.db.members.push({ ...base(), userUuid: u.uuid, companyUuid: uuid, role: 'ADVISOR' })
    return { existing }
  }),
  removeAdvisor: mutation('Mali müşavir hesabını kaldırma', (c, uuid: string, userUuid: string) => {
    c.require('advisor-accounts:manage', uuid)
    const m = live(store.db.members).find((x) => x.companyUuid === uuid && x.userUuid === userUuid && x.role === 'ADVISOR')
    if (!m) throw new ApiError('Üyelik bulunamadı.', 404)
    touch(m, { deletedAt: nowISO() })
  }),
}

// ——— Ödemeler ———
const payRow = (p: Payment) => {
  const e = store.db.employees.find((x) => x.uuid === p.employeeUuid)
  return { ...p, employeeName: employeeName(p.employeeUuid), iban: e?.iban ?? '', companyName: companyName(p.companyUuid) }
}
export type PaymentRow = ReturnType<typeof payRow>
export type PaymentInput = Omit<Input<Payment>, 'sourcePeriodUuid' | 'companyUuid'>

export const payments = {
  list: query((c, p: { companyUuid?: string; period?: string } = {}) => {
    const s = c.scope('payments:list', p.companyUuid)
    return live(store.db.payments).filter((x) => s.has(x.companyUuid) && (!p.period || x.period === p.period)).map(payRow).sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || a.employeeName.localeCompare(b.employeeName, 'tr'))
  }),
  get: query((c, uuid: string) => {
    const p = find(store.db.payments, uuid, 'Ödeme')
    c.require('payments:list', p.companyUuid)
    return payRow(p)
  }),
  create: mutation('Ödeme oluşturma', (c, i: PaymentInput) => {
    const e = find(store.db.employees, i.employeeUuid, 'Çalışan')
    c.require('payments:create', e.companyUuid)
    const p: Payment = { ...base(), ...i, companyUuid: e.companyUuid }
    store.db.payments.push(p)
    return p.uuid
  }),
  update: mutation('Ödeme güncelleme', (c, uuid: string, i: PaymentInput) => {
    const p = find(store.db.payments, uuid, 'Ödeme')
    c.require('payments:update', p.companyUuid)
    const e = find(store.db.employees, i.employeeUuid, 'Çalışan')
    c.require('payments:update', e.companyUuid)
    touch(p, { ...i, companyUuid: e.companyUuid })
    return uuid
  }),
  remove: mutation('Ödeme silme', (c, uuid: string) => {
    const p = find(store.db.payments, uuid, 'Ödeme')
    c.require('payments:delete', p.companyUuid)
    if (p.status === 'PAID') throw new ApiError('Ödenmiş kayıt silinemez; önce durumunu değiştirin.', 409)
    touch(p, { deletedAt: nowISO() })
  }),
  markPaid: mutation('Toplu ödendi işaretleme', (c, uuids: string[]) => {
    let n = 0
    for (const u of uuids) {
      const p = find(store.db.payments, u, 'Ödeme')
      c.require('payments:update', p.companyUuid)
      if (p.status !== 'PENDING') continue
      touch(p, { status: 'PAID' })
      n++
    }
    return n
  }),
  statistics: query((c, q: { companyUuid?: string } = {}) => {
    const s = c.scope('payments:list', q.companyUuid)
    const all = live(store.db.payments).filter((p) => s.has(p.companyUuid))
    const t = today()
    const [y, m] = t.split('-').map(Number)
    const sum = (f: (p: Payment) => boolean) => round2(all.filter(f).reduce((a, p) => a + p.amount, 0))
    const inMonth = (p: Payment, k: { year: number; month: number }) => p.paymentDate >= monthStart(k.year, k.month) && p.paymentDate <= monthEnd(k.year, k.month)
    const st = (p: Payment, ...x: PaymentStatus[]) => x.includes(p.status)
    const upcoming = all.filter((p) => p.status === 'PENDING' && p.paymentDate >= t).map((p) => p.paymentDate).sort()[0] ?? null
    return {
      thisMonth: sum((p) => inMonth(p, { year: y, month: m }) && st(p, 'PENDING', 'PAID')),
      pending: sum((p) => p.status === 'PENDING'),
      pendingCount: all.filter((p) => p.status === 'PENDING').length,
      pendingAdvance: sum((p) => p.type === 'ADVANCE' && p.status === 'PENDING'),
      nextDate: upcoming,
      byCompany: [...s].map((u) => ({ name: companyName(u), amount: sum((p) => p.companyUuid === u && inMonth(p, { year: y, month: m }) && st(p, 'PENDING', 'PAID')) })),
      trend: Array.from({ length: 6 }, (_, i) => {
        const k = shiftMonth(y, m, i - 5)
        return { ...k, amount: sum((p) => inMonth(p, k) && st(p, 'PENDING', 'PAID')) }
      }),
    }
  }),
}

// ——— Devam kodları ———
export const attendanceCodes = {
  list: query((c, p: { companyUuid?: string } = {}) => {
    const s = c.scope('attendance-codes:list')
    return live(store.db.attendanceCodes).filter((x) => !x.companyUuid || (s.has(x.companyUuid) && (!p.companyUuid || x.companyUuid === p.companyUuid)))
      .map((x) => ({ ...x, companyName: x.companyUuid ? companyName(x.companyUuid) : 'Tüm şirketler' }))
  }),
  save: mutation('Devam kodu kaydetme', (c, uuid: string | null, i: Omit<Input<AttendanceCode>, 'isSystem'>) => {
    c.require(uuid ? 'attendance-codes:update' : 'attendance-codes:create', i.companyUuid)
    const code = i.code.trim().toLocaleUpperCase('tr')
    if (live(store.db.attendanceCodes).some((x) => x.uuid !== uuid && x.companyUuid === i.companyUuid && x.code === code)) throw new ApiError('Bu kod zaten tanımlı.', 409)
    if (!uuid) return void store.db.attendanceCodes.push({ ...base(), ...i, code, isSystem: false })
    const x = find(store.db.attendanceCodes, uuid, 'Devam kodu')
    c.require('attendance-codes:update', x.companyUuid)
    if (x.isSystem && (code !== x.code || i.companyUuid !== x.companyUuid || i.effect !== x.effect)) throw new ApiError('Sistem kodunun kodu, kapsamı ve etkisi değiştirilemez.', 409)
    touch(x, { ...i, code })
  }),
  remove: mutation('Devam kodu silme', (c, uuid: string) => {
    const x = find(store.db.attendanceCodes, uuid, 'Devam kodu')
    c.require('attendance-codes:delete', x.companyUuid)
    if (x.isSystem) throw new ApiError('Sistem kodları silinemez.', 409)
    const periods = new Map(live(store.db.periods).map((p) => [p.uuid, p.companyUuid]))
    if (store.db.days.some((d) => d.code === x.code && (!x.companyUuid || periods.get(d.periodUuid) === x.companyUuid))) throw new ApiError('Bu kod puantajda kullanılıyor; pasife alabilirsiniz.', 409)
    touch(x, { deletedAt: nowISO() })
  }),
}

// ——— Görev tanımları ———
export const jobDescriptions = {
  list: query((c, p: { companyUuid?: string } = {}) => {
    const s = c.scope('job-descriptions:list')
    return live(store.db.jobDescriptions).filter((x) => !x.companyUuid || (s.has(x.companyUuid) && (!p.companyUuid || x.companyUuid === p.companyUuid)))
      .map((x) => ({ ...x, companyName: x.companyUuid ? companyName(x.companyUuid) : 'Tüm şirketler', employeeCount: live(store.db.employees).filter((e) => e.jobDescriptionUuid === x.uuid && e.status === 'ACTIVE' && s.has(e.companyUuid)).length })).sort(byTr((x) => x.title))
  }),
  get: query((c, uuid: string) => {
    const s = c.scope('job-descriptions:view')
    const x = find(store.db.jobDescriptions, uuid, 'Görev tanımı')
    c.require('job-descriptions:view', x.companyUuid)
    return {
      ...x, companyName: x.companyUuid ? companyName(x.companyUuid) : 'Tüm şirketler',
      employees: live(store.db.employees).filter((e) => e.jobDescriptionUuid === uuid && e.status === 'ACTIVE' && s.has(e.companyUuid)).map((e) => ({ uuid: e.uuid, fullName: `${e.firstName} ${e.lastName}`, companyName: companyName(e.companyUuid) })),
    }
  }),
  save: mutation('Görev tanımı kaydetme', (c, uuid: string | null, i: Input<JobDescription>) => {
    c.require(uuid ? 'job-descriptions:update' : 'job-descriptions:create', i.companyUuid)
    if (!uuid) {
      const x: JobDescription = { ...base(), ...i }
      store.db.jobDescriptions.push(x)
      return x.uuid
    }
    const x = find(store.db.jobDescriptions, uuid, 'Görev tanımı')
    c.require('job-descriptions:update', x.companyUuid)
    touch(x, i)
    return uuid
  }),
  remove: mutation('Görev tanımı silme', (c, uuid: string) => {
    const x = find(store.db.jobDescriptions, uuid, 'Görev tanımı')
    c.require('job-descriptions:delete', x.companyUuid)
    for (const e of store.db.employees) if (e.jobDescriptionUuid === uuid) touch(e, { jobDescriptionUuid: '' })
    touch(x, { deletedAt: nowISO() })
  }),
}

// ——— Sistem Sahibi ———
export const system = {
  users: query((c) => {
    c.require('users:list')
    return live(store.db.users).map((u) => ({
      uuid: u.uuid, name: u.name, email: u.email, globalRole: u.globalRole ?? null,
      memberships: live(store.db.members).filter((m) => m.userUuid === u.uuid).map((m) => ({ uuid: m.uuid, companyUuid: m.companyUuid, companyName: companyName(m.companyUuid), role: m.role })),
    })).sort(byTr((u) => u.name))
  }),
  saveUser: mutation('Kullanıcı kaydetme', async (c, uuid: string | null, i: { name: string; email: string; password: string; globalRole: 'SYSTEM_OWNER' | 'HR_MANAGER' | null; role: CompanyRole; companyUuids: string[] }) => {
    c.require('users:update')
    const email = i.email.trim().toLowerCase()
    if (live(store.db.users).some((u) => u.uuid !== uuid && u.email.toLowerCase() === email)) throw new ApiError('Bu e-posta kullanımda.', 409)
    if (uuid === c.s.userUuid && i.globalRole !== 'SYSTEM_OWNER') throw new ApiError('Kendi Sistem Sahibi rolünüzü kaldıramazsınız.', 409)
    if (i.password && i.password.length < 8) throw new ApiError('Şifre en az 8 karakter olmalı.')
    if (!uuid && !i.password) throw new ApiError('Şifre gerekli.')
    const patch = { name: i.name, email, globalRole: i.globalRole ?? undefined, ...(i.password ? { passwordHash: await hashPassword(i.password) } : {}) }
    let id = uuid
    if (uuid) touch(find(store.db.users, uuid, 'Kullanıcı'), patch)
    else {
      const u = { ...base(), passwordHash: '', ...patch }
      store.db.users.push(u)
      id = u.uuid
    }
    const want = new Set(i.globalRole ? [] : i.companyUuids)
    for (const m of live(store.db.members).filter((x) => x.userUuid === id)) if (!want.delete(m.companyUuid)) touch(m, { deletedAt: nowISO() })
    else touch(m, { role: i.role })
    for (const u of want) store.db.members.push({ ...base(), userUuid: id!, companyUuid: u, role: i.role })
  }),
  removeUser: mutation('Kullanıcı silme', (c, uuid: string) => {
    c.require('users:delete')
    if (uuid === c.s.userUuid) throw new ApiError('Kendi hesabınızı silemezsiniz.', 409)
    touch(find(store.db.users, uuid, 'Kullanıcı'), { deletedAt: nowISO() })
  }),
  auditLogs: query((c) => {
    c.require('audit-logs:list')
    return store.db.auditLogs
  }),
}
