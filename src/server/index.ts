import { loadDb, persist, store } from './db'
import { compensations, employeeDocuments, employees } from './modules/employees'
import { creditLeaves, leaves } from './modules/leaves'
import { mailLogs } from './modules/mail'
import { attendanceCodes, auth, companyProfiles, jobDescriptions, payments, system } from './modules/org'
import { payroll } from './modules/payroll'
import { pdksImport, timesheets } from './modules/timesheets'
import { today } from './rules/dates'
import { seed } from './seed'

/** Tarayıcı içi API. Gerçek backend'e geçişte bu nesnenin yerini Eden istemcisi alır. */
export const api = {
  auth, employees, compensations, employeeDocuments, attendanceCodes, timesheets, pdksImport, leaves, creditLeaves,
  payroll, companyProfiles, payments, jobDescriptions, mailLogs, system,
}

export async function startServer() {
  await loadDb(seed)
  // İleri tarihli çıkışlar günü gelince "Ayrıldı" olur
  const due = store.db.employees.filter((e) => e.status === 'ACTIVE' && e.exitDate && e.exitDate < today())
  for (const e of due) e.status = 'LEFT'
  if (due.length) await persist()
}
