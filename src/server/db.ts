import type * as T from './types'

export interface DB {
  users: T.User[]
  members: T.CompanyMember[]
  companies: T.Company[]
  bankAccounts: T.CompanyBankAccount[]
  employees: T.Employee[]
  compensations: T.Compensation[]
  documents: T.EmployeeDocument[]
  attendanceCodes: T.AttendanceCode[]
  periods: T.TimesheetPeriod[]
  days: T.TimesheetDay[]
  pdksImports: T.PdksImport[]
  leaveTypes: T.LeaveType[]
  leaves: T.LeaveRecord[]
  leaveBalances: T.LeaveBalance[]
  creditLeaves: T.CreditLeaveEntry[]
  payrollEntries: T.PayrollEntry[]
  payments: T.Payment[]
  jobDescriptions: T.JobDescription[]
  mailLogs: T.MailLog[]
  auditLogs: T.AuditLog[]
}

export const emptyDb = (): DB => ({
  users: [], members: [], companies: [], bankAccounts: [], employees: [], compensations: [], documents: [],
  attendanceCodes: [], periods: [], days: [], pdksImports: [], leaveTypes: [], leaves: [], leaveBalances: [],
  creditLeaves: [], payrollEntries: [], payments: [], jobDescriptions: [], mailLogs: [], auditLogs: [],
})

/** Bellekteki veritabanı; IndexedDB'ye tek anlık görüntü olarak yazılır. */
export const store: { db: DB } = { db: emptyDb() }

const DB_NAME = 'ik-app'
const SNAPSHOT = 'snapshot-v1'
const hasIdb = typeof indexedDB !== 'undefined'
const memFiles = new Map<string, Blob>()

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv')
      r.result.createObjectStore('files')
    }
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
async function tx<R>(name: 'kv' | 'files', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const d = await open()
  try {
    return await new Promise<R>((res, rej) => {
      const t = d.transaction(name, mode)
      const r = fn(t.objectStore(name))
      t.oncomplete = () => res(r.result)
      t.onerror = () => rej(t.error)
      t.onabort = () => rej(t.error)
    })
  } finally {
    d.close()
  }
}

export async function loadDb(seed: () => Promise<DB>) {
  const saved = hasIdb ? ((await tx('kv', 'readonly', (s) => s.get(SNAPSHOT))) as DB | undefined) : undefined
  if (saved) store.db = { ...emptyDb(), ...saved }
  else {
    store.db = await seed()
    await persist()
  }
}
export async function persist() {
  if (hasIdb) await tx('kv', 'readwrite', (s) => s.put(store.db, SNAPSHOT))
}
export async function resetDb() {
  if (!hasIdb) return
  await tx('kv', 'readwrite', (s) => s.clear())
  await tx('files', 'readwrite', (s) => s.clear())
}

export const files = {
  put: async (id: string, b: Blob) => {
    if (hasIdb) await tx('files', 'readwrite', (s) => s.put(b, id))
    else memFiles.set(id, b)
  },
  get: async (id: string): Promise<Blob | undefined> =>
    hasIdb ? ((await tx('files', 'readonly', (s) => s.get(id))) as Blob | undefined) : memFiles.get(id),
  remove: async (id: string) => {
    if (hasIdb) await tx('files', 'readwrite', (s) => s.delete(id))
    else memFiles.delete(id)
  },
}

export const uid = () => crypto.randomUUID()
export const nowISO = () => new Date().toISOString()
export const base = (): T.Base => {
  const n = nowISO()
  return { uuid: uid(), createdAt: n, updatedAt: n, deletedAt: null }
}
export const live = <X extends T.Base>(list: X[]) => list.filter((x) => !x.deletedAt)
export const touch = <X extends T.Base>(x: X, patch: Partial<X>): X => Object.assign(x, patch, { updatedAt: nowISO() })

export async function hashPassword(pw: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ik-app:${pw}`))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
