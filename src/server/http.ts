import { can, isGlobal, type Session } from '@/lib/auth/permissions'
import { splitName } from '@/lib/utils'
import { base, live, persist, store } from './db'
import type { Base, User } from './types'

export class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
    this.name = 'ApiError'
  }
}

const SESSION_KEY = 'ik-session'
const ls = typeof localStorage === 'undefined' ? null : localStorage
let memSession: string | null = null
export const sessionStore = {
  get: () => (ls ? ls.getItem(SESSION_KEY) : memSession),
  set: (v: string | null) => {
    if (!ls) memSession = v
    else if (v) ls.setItem(SESSION_KEY, v)
    else ls.removeItem(SESSION_KEY)
  },
}

export function buildSession(u: User): Session {
  return {
    userUuid: u.uuid,
    name: u.name,
    ...splitName(u.name, u.lastName),
    email: u.email,
    phone: u.phone ?? '',
    globalRole: u.globalRole,
    memberships: live(store.db.members)
      .filter((m) => m.userUuid === u.uuid)
      .flatMap((m) => {
        const c = live(store.db.companies).find((x) => x.uuid === m.companyUuid)
        return c ? [{ companyUuid: c.uuid, companyName: c.name, role: m.role }] : []
      }),
  }
}
export const currentSession = (): Session | null => {
  const id = sessionStore.get()
  const u = id ? live(store.db.users).find((x) => x.uuid === id) : undefined
  return u ? buildSession(u) : null
}

export class Ctx {
  constructor(public s: Session) {}
  require(perm: string, companyUuid?: string | null) {
    if (!can(this.s, perm, companyUuid)) throw new ApiError('Bu işlem için yetkiniz yok.', 403)
  }
  can = (perm: string, companyUuid?: string | null) => can(this.s, perm, companyUuid)
  /** Yetkinin geçerli olduğu şirketler; companyUuid verilirse ona daraltılır. */
  scope(perm: string, companyUuid?: string | null): Set<string> {
    this.require(perm)
    const all = live(store.db.companies).map((c) => c.uuid).filter((u) => can(this.s, perm, u))
    return new Set(companyUuid && companyUuid !== 'all' ? all.filter((u) => u === companyUuid) : all)
  }
  get isGlobal() {
    return isGlobal(this.s)
  }
}

export function find<X extends Base>(list: X[], uuid: string, label = 'Kayıt'): X {
  const x = list.find((r) => r.uuid === uuid && !r.deletedAt)
  if (!x) throw new ApiError(`${label} bulunamadı.`, 404)
  return x
}

const LATENCY = typeof window === 'undefined' ? 0 : 90
const wait = () => new Promise((r) => setTimeout(r, LATENCY))
const context = () => {
  const s = currentSession()
  if (!s) throw new ApiError('Oturum açmanız gerekiyor.', 401)
  return new Ctx(s)
}

export function query<A extends unknown[], R>(fn: (c: Ctx, ...a: A) => R | Promise<R>) {
  return async (...a: A): Promise<R> => {
    await wait()
    return structuredClone(await fn(context(), ...a))
  }
}

/** Mutasyonlar sıraya girer ve hata olursa tüm değişiklikler geri alınır (tek transaction). */
let queue: Promise<unknown> = Promise.resolve()
export function mutation<A extends unknown[], R>(action: string, fn: (c: Ctx, ...a: A) => R | Promise<R>) {
  return (...a: A): Promise<R> => {
    const run = queue.then(async () => {
      await wait()
      const c = context()
      const snapshot = structuredClone(store.db)
      try {
        const r = await fn(c, ...a)
        store.db.auditLogs.unshift({ ...base(), action, userName: c.s.name, summary: auditSummary(a) })
        store.db.auditLogs.length = Math.min(store.db.auditLogs.length, 500)
        await persist()
        return structuredClone(r)
      } catch (e) {
        store.db = snapshot
        throw e
      }
    })
    queue = run.catch(() => undefined)
    return run
  }
}
const auditSummary = (a: unknown[]) =>
  a.map((x) => (typeof x === 'string' ? x.slice(0, 8) : Array.isArray(x) ? `${x.length} kayıt` : '')).filter(Boolean).join(', ')

export const companyName = (uuid: string | null) => store.db.companies.find((c) => c.uuid === uuid)?.name ?? '—'
export const employeeName = (uuid: string) => {
  const e = store.db.employees.find((x) => x.uuid === uuid)
  return e ? `${e.firstName} ${e.lastName}` : '—'
}
export const byTr = <X>(f: (x: X) => string) => (a: X, b: X) => f(a).localeCompare(f(b), 'tr')
