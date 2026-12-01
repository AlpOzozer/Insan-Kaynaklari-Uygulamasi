import type { ISODate, PdksFlag } from '../types'
import { addDays, monthDays, monthEnd, monthStart } from './dates'
import { isHoliday } from './holidays'

export interface PdksRow {
  cardNo: string
  name: string
  date: ISODate
  entry: string
  exit: string
  status: string
}
export interface PdksPerson {
  key: string
  cardNo: string
  name: string
  rows: PdksRow[]
}

/** Türkçe karakter ve büyük/küçük harf duyarsız metin */
export const normalizeText = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
/** Sözcük sırasından da bağımsız ad anahtarı */
export const nameKey = (s: string) => normalizeText(s).split(' ').filter(Boolean).sort().join(' ')
export const cardKey = (s: string) => s.trim().replace(/^0+(?=\d)/, '')

export function groupPeople(rows: PdksRow[]): PdksPerson[] {
  const map = new Map<string, PdksPerson>()
  for (const r of rows) {
    const key = r.cardNo ? `c:${cardKey(r.cardNo)}` : `n:${nameKey(r.name)}`
    const p = map.get(key) ?? { key, cardNo: r.cardNo, name: r.name, rows: [] }
    p.rows.push(r)
    if (!p.name) p.name = r.name
    map.set(key, p)
  }
  return [...map.values()]
}

export interface MatchCandidate { uuid: string; name: string; pdksCardNo: string }
/** Önce kart no, sonra ad-soyad. Birden fazla kişiye uyuyorsa eşleştirilmez (İK elle bağlar). */
export function matchPerson(p: { cardNo: string; name: string }, list: MatchCandidate[]): { uuid: string; by: 'card' | 'name' } | null {
  if (p.cardNo) {
    const hits = list.filter((e) => e.pdksCardNo && cardKey(e.pdksCardNo) === cardKey(p.cardNo))
    if (hits.length === 1) return { uuid: hits[0].uuid, by: 'card' }
  }
  const k = nameKey(p.name)
  if (!k) return null
  const hits = list.filter((e) => nameKey(e.name) === k)
  return hits.length === 1 ? { uuid: hits[0].uuid, by: 'name' } : null
}

export interface SuggestedDay { date: ISODate; code: string | null; flags: PdksFlag[]; detail: string }

/** §9.3 — Perkotek → puantaj kural motoru */
export function suggestDays(p: {
  rows: PdksRow[]
  year: number
  month: number
  startDate: ISODate
  exitDate?: ISODate | ''
  /** Sistemdeki izin kaydının o güne karşılık gelen kodu */
  leaveCodeOn: (d: ISODate) => string | null
  /** Rapordaki son tarih (tüm kişiler) */
  reportLastDate: ISODate
}): SuggestedDay[] {
  const byDate = new Map<ISODate, PdksRow[]>()
  for (const r of p.rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r])
  const end = monthEnd(p.year, p.month)

  const out = monthDays(p.year, p.month).map((date): SuggestedDay & { absent?: boolean } => {
    if (date < p.startDate) return { date, code: null, flags: [], detail: 'İşe girişten önce' }
    if (p.exitDate && date > p.exitDate) return { date, code: 'Ç', flags: [], detail: 'Çıkıştan sonra' }
    const rows = byDate.get(date)
    if (!rows) return { date, code: null, flags: [], detail: 'Raporda yok' }

    // Aynı gün birden çok satır birleştirilir: en erken giriş, en geç çıkış, tüm durumlar
    const entry = rows.map((r) => r.entry).filter(Boolean).sort()[0] ?? ''
    const exit = rows.map((r) => r.exit).filter(Boolean).sort().at(-1) ?? ''
    const statuses = [...new Set(rows.map((r) => normalizeText(r.status)).filter(Boolean))]
    const has = (...k: string[]) => statuses.some((s) => k.some((x) => s.includes(x)))
    const flags: PdksFlag[] = []
    const detail = [entry || exit ? `${entry || '—'} → ${exit || '—'}` : '', ...new Set(rows.map((r) => r.status).filter(Boolean))].filter(Boolean).join(' · ')
    const leave = p.leaveCodeOn(date)
    const isRest = has('hafta tatili')
    const unpaid = has('ucretsiz')

    if (entry || exit) {
      if (!exit) flags.push('NO_EXIT')
      if (!entry) flags.push('NO_ENTRY')
      if (isRest) flags.push('WORKED_ON_WEEKLY_HOLIDAY')
      if (leave || has('alacak izin', 'saglik raporu', 'ucretli izin')) flags.push('LEAVE_CONFLICT')
      if (date === p.reportLastDate && date < end && !exit) flags.push('LAST_DAY_INCOMPLETE')
      const code = isHoliday(date) ? 'RÇ' : date === p.startDate ? 'G' : 'N'
      return { date, code, flags, detail }
    }
    if (isRest) return { date, code: 'H', flags, detail }
    const mapped = has('alacak izin') ? 'SZ' : has('saglik raporu') ? 'R' : has('ucretli izin') && !unpaid ? 'Üİ' : null
    if (mapped) {
      if (leave && leave !== mapped) flags.push('LEAVE_CONFLICT')
      return { date, code: leave ?? mapped, flags, detail }
    }
    if (has('resmi tatil') || isHoliday(date)) return { date, code: 'T', flags, detail }
    if (leave) return { date, code: leave, flags, detail }
    if (has('devamsiz') || !statuses.length) {
      flags.push('ABSENT')
      if (date === p.reportLastDate && date < end) flags.push('LAST_DAY_INCOMPLETE')
      return { date, code: null, flags, detail: detail || 'Kayıt yok', absent: true }
    }
    return { date, code: null, flags: ['UNKNOWN_STATUS'], detail }
  })

  // Ayın başında / sonunda ≥3 gün kesintisiz devamsızlık (hafta tatili ve resmi tatil bloğu kırmaz)
  const mark = (list: typeof out, flag: PdksFlag) => {
    const run: typeof out = []
    for (const d of list) {
      if (d.absent) run.push(d)
      else if (d.code !== 'H' && d.code !== 'T') break
    }
    if (run.length >= 3) for (const d of run) d.flags.push(flag)
  }
  const reported = out.filter((d) => byDate.has(d.date) && d.date >= p.startDate && !(p.exitDate && d.date > p.exitDate))
  if (reported.length && reported[0].date <= addDays(monthStart(p.year, p.month), 2)) mark(reported, 'START_ABSENT')
  mark([...reported].reverse(), 'END_ABSENT')
  return out.map(({ date, code, flags, detail }) => ({ date, code, flags, detail }))
}
