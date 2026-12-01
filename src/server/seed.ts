import { makeIban } from '@/lib/iban'
import { base, type DB, emptyDb, hashPassword, store } from './db'
import { blankEmployee, createEmployeeRecord, monthlyNet } from './modules/employees'
import { dayIndex, periodEmployees, prefillPeriod } from './modules/leave-sync'
import { pinPayrollEntries } from './modules/payroll'
import { addDays, addMonths, daysInMonth, iso, isSunday, monthDays, shiftMonth, today } from './rules/dates'
import { isHoliday } from './rules/holidays'
import { leaveWorkDays } from './rules/leave'
import { calculatePayroll } from './rules/payroll'
import type { AttendanceCode, CodeColor, CodeEffect, Company, CompanyRole, PeriodStatus, TimesheetPeriod } from './types'

/** Yalnızca yerel geliştirme içindir. Demo hesaplarının ortak şifresi. */
export const DEMO_PASSWORD = 'demo1234'
export const DEMO_ACCOUNTS = [
  { email: 'yonetici@ornek.test', name: 'Selin Aksoy', label: 'İnsan Kaynakları Yöneticisi', scope: 'Tüm şirketler' },
  { email: 'ik@ornek.test', name: 'Deniz Korkmaz', label: 'İnsan Kaynakları', scope: 'Tek şirket' },
  { email: 'ik.coklu@ornek.test', name: 'Ece Yalın', label: 'İnsan Kaynakları', scope: 'Çoklu şirket' },
  { email: 'muhasebe@ornek.test', name: 'Murat Tunç', label: 'Muhasebe', scope: 'Tüm şirketler' },
  { email: 'musavir@ornek.test', name: 'Nihan Ersoy', label: 'Mali Müşavir', scope: 'Atandığı şirketler' },
  { email: 'sistem@ornek.test', name: 'Sistem Sahibi', label: 'Sistem Sahibi', scope: 'Tam yetki' },
] as const

const CODES: Array<[string, string, CodeEffect, boolean, CodeColor, number?]> = [
  ['N', 'Normal Çalışma', 'WORKED', true, 'teal'],
  ['T', 'Resmi Tatil', 'WEEKLY_HOLIDAY', false, 'violet'],
  ['H', 'Hafta Tatili', 'WEEKLY_HOLIDAY', false, 'gray'],
  ['R', 'Raporlu', 'REPORTED', false, 'orange'],
  ['E', 'Eksik Gün', 'DEDUCTION', false, 'red'],
  ['Ü', 'Ücretsiz İzin', 'UNPAID_LEAVE', false, 'pink'],
  ['Üİ', 'Ücretli İzin', 'PAID_LEAVE', true, 'blue'],
  ['Yİ', 'Yıllık İzin', 'PAID_LEAVE', true, 'blue'],
  ['M', 'Mazeretsiz Devamsızlık', 'DEDUCTION', false, 'red'],
  ['G', 'Yeni Giriş', 'WORKED', true, 'cyan'],
  ['Ç', 'Çıkış', 'DEDUCTION', false, 'gray'],
  ['Y', 'Yarım Gün', 'DEDUCTION', false, 'amber', 0.5],
  ['P', 'Part-Time', 'WORKED', true, 'cyan'],
  ['DB', 'Doğum / Babalık İzni', 'PAID_LEAVE', true, 'pink'],
  ['K', 'Kısmi İstihdam', 'WORKED', true, 'cyan'],
  ['SZ', 'Serbest Zaman İzni', 'PAID_LEAVE', true, 'amber'],
  ['RÇ', 'Resmi Tatilde Çalıştı', 'EXTRA_PAYMENT', true, 'violet'],
]
const LEAVE_TYPES: Array<[string, string, boolean, boolean]> = [
  ['Yıllık İzin', 'Yİ', true, true],
  ['Ücretsiz İzin', 'Ü', false, false],
  ['Mazeret İzni', 'Üİ', true, false],
  ['Raporlu', 'R', false, false],
  ['Serbest Zaman İzni', 'SZ', true, false],
  ['Doğum/Babalık İzni', 'DB', true, false],
]
const FIRST = ['Ahmet', 'Ayşe', 'Burak', 'Ceren', 'Cem', 'Derya', 'Emre', 'Elif', 'Fatih', 'Gizem', 'Hakan', 'İrem', 'Kaan', 'Leyla', 'Mert', 'Nazlı', 'Onur', 'Pınar', 'Rıza', 'Sevgi', 'Tolga', 'Ümit', 'Volkan', 'Yasemin', 'Zehra', 'Şule', 'Çağrı', 'Işıl']
const LAST = ['Arslan', 'Bulut', 'Çelik', 'Doğan', 'Erdem', 'Güneş', 'Işık', 'Kaya', 'Kılıç', 'Öztürk', 'Polat', 'Sarı', 'Şahin', 'Taş', 'Uçar', 'Yıldız', 'Aydın', 'Bozkurt', 'Koç', 'Özkan', 'Toprak']
const ROLES: Array<[string, string, number]> = [
  ['Garson', 'SALON', 32000], ['Aşçı', 'MUTFAK', 46000], ['Komi', 'SALON', 28500], ['Kasiyer', 'SALON', 31000], ['Bulaşıkçı', 'MUTFAK', 28500],
  ['Şube Müdürü', 'İDARİ', 68000], ['Vale', 'VALE', 29500], ['Barista', 'SALON', 33500], ['Aşçı Yardımcısı', 'MUTFAK', 36000], ['Depo Sorumlusu', 'İDARİ', 37500],
]

export async function seed(): Promise<DB> {
  store.db = emptyDb()
  const db = store.db
  let s = 20261201
  const rnd = () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
  const pick = <X>(l: readonly X[]) => l[int(0, l.length - 1)]
  const t = today()
  const [ty, tm] = t.split('-').map(Number)

  for (const [code, label, effect, worked, color, mult] of CODES)
    db.attendanceCodes.push({ ...base(), companyUuid: null, code, label, effect, countsAsWorkedDay: worked, affectsPayroll: ['DEDUCTION', 'UNPAID_LEAVE', 'REPORTED', 'EXTRA_PAYMENT'].includes(effect), multiplier: mult ?? 1, tracksHours: code === 'N' || code === 'RÇ', color, isActive: true, isSystem: true } satisfies AttendanceCode)
  for (const [name, attendanceCode, isPaid, countsAgainstBalance] of LEAVE_TYPES)
    db.leaveTypes.push({ ...base(), companyUuid: null, name, attendanceCode, isPaid, countsAgainstBalance })

  const companies = [['Merkez Şube', 'Örnek Gıda Merkez Ltd. Şti.', 5, 20], ['Şube A', 'Örnek Gıda A Ltd. Şti.', 5, 0], ['Şube B', 'Örnek Gıda B A.Ş.', 7, 22]].map(([name, legalName, salaryDay, advanceDay], i): Company => ({
    ...base(), name: String(name), legalName: String(legalName), brand: 'Örnek Lokanta', taxOffice: ['Kadıköy', 'Üsküdar', 'Beşiktaş'][i], taxNumber: `000000000${i + 1}`, sgkNumber: `0.0000.00.00.00000${i + 1}`,
    ownerName: 'Örnek Holding', address: `Örnek Mah. ${i + 1}. Sok. No: ${i + 3}, İstanbul`, salaryDay: Number(salaryDay), advanceDay: Number(advanceDay), advisorName: 'Nihan Ersoy', advisorFirm: 'Ersoy Mali Müşavirlik (demo)',
    advisorEmail: 'musavir@ornek.test', advisorPhone: '0212 000 00 00', advisorCc: i === 0 ? 'bordro@ornek.test' : '', autoEmailAdvisor: i !== 2,
  }))
  db.companies.push(...companies)
  let acc = 1
  const iban = () => makeIban(`9999900000${String(acc++).padStart(12, '0')}`)
  for (const [i, c] of companies.entries())
    db.bankAccounts.push({ ...base(), companyUuid: c.uuid, bank: (['GARANTI', 'ISBANK', 'AKBANK'] as const)[i], branch: 'Merkez', accountName: c.legalName, iban: iban(), purposes: ['SALARY', 'ADVANCE', 'OTHER'], isDefault: true })

  const passwordHash = await hashPassword(DEMO_PASSWORD)
  const member = (email: string, role: CompanyRole, list: Company[]) => {
    const a = DEMO_ACCOUNTS.find((x) => x.email === email)!
    const u = { ...base(), name: a.name, email, passwordHash }
    db.users.push(u)
    for (const c of list) db.members.push({ ...base(), userUuid: u.uuid, companyUuid: c.uuid, role })
  }
  db.users.push({ ...base(), name: 'Selin Aksoy', email: 'yonetici@ornek.test', passwordHash, globalRole: 'HR_MANAGER' }, { ...base(), name: 'Sistem Sahibi', email: 'sistem@ornek.test', passwordHash, globalRole: 'SYSTEM_OWNER' })
  member('ik@ornek.test', 'HR', [companies[0]])
  member('ik.coklu@ornek.test', 'HR', [companies[1], companies[2]])
  member('muhasebe@ornek.test', 'ACCOUNTING', companies)
  member('musavir@ornek.test', 'ADVISOR', companies)

  for (const [title, department] of ROLES)
    db.jobDescriptions.push({
      ...base(), companyUuid: title === 'Vale' ? companies[0].uuid : null, title, department, summary: `${title} pozisyonunun görev ve sorumlulukları.`,
      responsibilities: ['Vardiya planına uygun çalışmak', 'Hijyen ve iş güvenliği kurallarına uymak', 'Ekip içi iletişimi sürdürmek'], requirements: ['En az 1 yıl deneyim tercih sebebidir', 'Vardiyalı çalışmaya uygunluk'], workingHours: 'Haftada 6 gün, 09.00–18.00',
    })

  let n = 0
  for (const [ci, c] of companies.entries())
    for (let k = 0; k < [14, 11, 9][ci]; k++, n++) {
      const [position, department, pay] = k === 0 ? ROLES[5] : ROLES[(k + ci) % ROLES.length]
      // Her şubede deneme süresindeki ve yeni girenlerden örnekler bulunsun
      const start = k === 1 ? addDays(addMonths(t, -6), int(6, 14)) : k === 2 ? addMonths(t, -2) : k === 3 ? addDays(t, -int(20, 26)) : addDays(t, -int(400, 365 * (k === 4 ? 17 : 8)))
      const leaving = k === 5
      const prev = shiftMonth(ty, tm, -1)
      createEmployeeRecord({
        ...blankEmployee(), companyUuid: c.uuid, firstName: FIRST[n % FIRST.length], lastName: LAST[(n * 5 + ci) % LAST.length], gender: n % 2 ? 'FEMALE' : 'MALE',
        birthDate: k === 6 ? iso(1994, tm, Math.min(28, Number(t.slice(8)) + 3)) : k === 7 ? iso(1971, int(1, 12), int(1, 28)) : iso(int(1980, 2003), int(1, 12), int(1, 28)),
        phone: `0500 000 ${String(n).padStart(2, '0')} ${String(int(10, 99))}`, address: 'İstanbul', education: pick(['HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR'] as const), maritalStatus: pick(['MARRIED', 'SINGLE'] as const),
        position, department, employmentStartDate: start, iban: n % 9 === 4 ? '' : iban(), pdksCardNo: n % 8 === 3 ? '' : String(1001 + n), isRetired: k === 8, hasBes: n % 5 === 1, hasEnforcement: n % 11 === 6,
        jobDescriptionUuid: db.jobDescriptions.find((j) => j.title === position && (!j.companyUuid || j.companyUuid === c.uuid))?.uuid ?? '',
        exitDate: leaving ? iso(prev.year, prev.month, 18) : '', exitReason: leaving ? 'İstifa' : '', netSalary: pay + int(0, 8) * 500,
      })
    }

  // İzinler
  const type = (code: string) => db.leaveTypes.find((x) => x.attendanceCode === code)!.uuid
  const active = db.employees.filter((e) => e.status === 'ACTIVE' && e.employmentStartDate < addMonths(t, -6))
  for (const [i, e] of active.entries()) {
    const list: Array<[string, string, number]> = []
    if (i % 3 === 0) list.push([addDays(t, -int(40, 120)), 'Yİ', int(3, 7)])
    if (i % 5 === 1) list.push([addDays(t, -int(8, 24)), i % 2 ? 'R' : 'Üİ', int(1, 3)])
    if (i % 8 === 2) list.push([addDays(t, -1), 'Yİ', 4])
    if (i % 9 === 4) list.push([addDays(t, -int(12, 20)), 'SZ', 1])
    for (const [startDate, code, len] of list) {
      const endDate = addDays(startDate, len - 1)
      const days = leaveWorkDays(startDate, endDate)
      if (days) db.leaves.push({ ...base(), employeeUuid: e.uuid, leaveTypeUuid: type(code), startDate, endDate, days, note: '' })
    }
    if (i % 4 === 0) db.leaveBalances.push({ ...base(), employeeUuid: e.uuid, year: ty, carriedDays: i % 8 === 0 ? int(1, 6) : -int(1, 3) })
    if (i % 4 === 1) {
      db.creditLeaves.push({ ...base(), employeeUuid: e.uuid, date: addDays(t, -int(1, 60)), type: 'OVERTIME_EARNED', hours: int(4, 16), note: 'Yoğun hafta sonu', formNote: 'İmzalı form dosyada' })
      if (i % 8 === 1) db.creditLeaves.push({ ...base(), employeeUuid: e.uuid, date: addDays(t, -int(1, 10)), type: 'CREDIT_USED', hours: int(4, 12), note: '', formNote: '' })
    }
  }

  // Puantaj: son 3 ay tamamlanmış, önceki ay karışık durumda
  for (let back = 4; back >= 1; back--) {
    const { year, month } = shiftMonth(ty, tm, -back)
    for (const [ci, c] of companies.entries()) {
      const p: TimesheetPeriod = { ...base(), companyUuid: c.uuid, year, month, status: 'DRAFT' }
      db.periods.push(p)
      prefillPeriod(p)
      const idx = dayIndex(p.uuid)
      const draft = back === 1 && ci === 1
      for (const [ei, e] of periodEmployees(p).entries())
        for (const d of monthDays(year, month)) {
          if (d < e.employmentStartDate || idx.code(e.uuid, d)) continue
          const off = isSunday(d)
          const roll = rnd()
          if (draft && ei % 4 === 1 && [9, 10].includes(Number(d.slice(8)))) {
            idx.set(e.uuid, d, { flags: ['ABSENT'] })
            continue
          }
          if (draft && d > iso(year, month, 24) && ei % 3 === 0) continue
          const code = d === e.employmentStartDate ? 'G' : isHoliday(d) ? (roll < 0.3 ? 'RÇ' : 'T') : off ? 'H' : roll < 0.008 ? 'E' : roll < 0.014 ? 'Y' : 'N'
          const flags = draft && roll > 0.985 && code === 'N' ? (['NO_EXIT'] as const) : []
          idx.set(e.uuid, d, { code, overtimeHours: code === 'N' && roll > 0.96 ? int(1, 3) : 0, flags: [...flags] })
        }
      const status: PeriodStatus = back > 1 ? 'COMPLETED' : (['SENT_TO_ADVISOR', 'DRAFT', 'RECEIVED_BY_ADVISOR'] as const)[ci]
      if (status === 'DRAFT') continue
      pinPayrollEntries(p)
      const next = shiftMonth(year, month, 1)
      const at = (day: number) => `${back === 1 ? t : iso(next.year, next.month, day)}T09:00:00.000Z`
      Object.assign(p, { status, employeeUuids: periodEmployees(p).map((e) => e.uuid), sentAt: at(1), sentByName: ci ? 'Ece Yalın' : 'Deniz Korkmaz', sentToEmail: 'musavir@ornek.test', receivedAt: status === 'SENT_TO_ADVISOR' ? null : at(2), completedAt: status === 'COMPLETED' ? at(3) : null, advisorNote: status === 'COMPLETED' ? 'Bordrolar hazırlandı.' : '' })
      if (c.autoEmailAdvisor)
        db.mailLogs.push({ ...base(), createdAt: at(1), toAddresses: ['musavir@ornek.test'], ccAddresses: c.advisorCc ? [c.advisorCc] : [], subject: `${c.name} — ${String(month).padStart(2, '0')}/${year} puantajı gönderildi`, bodyText: 'Puantaj sistemde hazırdır.', status: 'LOGGED', mode: 'log', relatedType: 'TimesheetPeriod', relatedUuid: p.uuid, createdByName: p.sentByName!, sentAt: at(1) })
      if (status !== 'COMPLETED') continue
      const paymentDate = iso(next.year, next.month, Math.min(c.salaryDay, daysInMonth(next.year, next.month)))
      for (const e of periodEmployees(p)) {
        const x = db.payrollEntries.find((r) => r.periodUuid === p.uuid && r.employeeUuid === e.uuid)!
        const { payable } = calculatePayroll({ ...x, year, month, codes: monthDays(year, month).flatMap((d) => idx.code(e.uuid, d) ?? []) })
        if (payable > 0)
          db.payments.push({ ...base(), companyUuid: c.uuid, employeeUuid: e.uuid, type: 'SALARY', amount: payable, period: `${year}-${String(month).padStart(2, '0')}`, paymentDate, status: paymentDate < t ? 'PAID' : 'PENDING', bankName: '', note: 'Maaş hesabından üretildi', sourcePeriodUuid: p.uuid })
      }
    }
  }
  const adv = db.employees.filter((e) => e.status === 'ACTIVE' && e.companyUuid === companies[0].uuid).slice(1, 4)
  for (const e of adv)
    db.payments.push({ ...base(), companyUuid: e.companyUuid, employeeUuid: e.uuid, type: 'ADVANCE', amount: Math.round((monthlyNet(e.uuid) ?? 30000) / 5000) * 1000, period: t.slice(0, 7), paymentDate: addDays(t, 6), status: 'PENDING', bankName: '', note: 'Avans talebi' })
  return db
}
