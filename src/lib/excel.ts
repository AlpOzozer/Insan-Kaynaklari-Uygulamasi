import type { ImportRow } from '@/server/modules/employees'
import { fromUTC, iso, isISODate } from '@/server/rules/dates'
import { normalizeText, type PdksRow } from '@/server/rules/pdks'
import { download, parseNum } from './utils'

export type CellValue = string | number | Date | null
export interface SheetData { name: string; rows: CellValue[][] }

export async function readSheets(file: File): Promise<SheetData[]> {
  if (file.size > 20 * 1024 * 1024) throw new Error('Dosya 20 MB sınırını aşıyor.')
  if (/\.csv$/i.test(file.name)) {
    const buf = await file.arrayBuffer()
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf)
    } catch {
      text = new TextDecoder('windows-1254').decode(buf)
    }
    return [{ name: 'CSV', rows: parseCsv(text) }]
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Yalnızca .xlsx ve .csv dosyaları desteklenir. Eski .xls dosyasını Excel’de .xlsx olarak kaydedin.')
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(await file.arrayBuffer())
  } catch {
    throw new Error('Excel dosyası okunamadı; dosya bozuk veya şifreli olabilir.')
  }
  return wb.worksheets.map((ws) => {
    const rows: CellValue[][] = []
    ws.eachRow({ includeEmpty: false }, (row) => {
      const r: CellValue[] = []
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        // Birleşik hücrelerde değer yalnızca ana hücreden okunur
        r[col - 1] = cell.isMerged && cell.master !== cell ? null : plain(cell.value)
      })
      rows.push(Array.from(r, (x) => x ?? null))
    })
    return { name: ws.name, rows }
  })
}
function plain(v: unknown): CellValue {
  if (v == null) return null
  if (typeof v === 'string' || typeof v === 'number' || v instanceof Date) return v
  if (typeof v === 'boolean') return v ? 'Evet' : 'Hayır'
  const o = v as { richText?: Array<{ text: string }>; result?: unknown; text?: unknown }
  if (o.richText) return o.richText.map((t) => t.text).join('')
  if ('result' in o) return plain(o.result)
  if ('text' in o) return plain(o.text)
  return null
}
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, '')
  const first = t.slice(0, t.indexOf('\n') + 1 || undefined)
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0]
  const rows: string[][] = [[]]
  let cur = ''
  let quoted = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) {
      rows.at(-1)!.push(cur)
      cur = ''
    } else if (ch === '\n') {
      rows.at(-1)!.push(cur)
      rows.push([])
      cur = ''
    } else if (ch !== '\r') cur += ch
  }
  rows.at(-1)!.push(cur)
  return rows.filter((r) => r.some((c) => c.trim()))
}

export const cellText = (v: CellValue | undefined): string => (v == null ? '' : v instanceof Date ? fromUTC(v) : String(v).trim())
export function cellDate(v: CellValue | undefined): string {
  if (v == null || v === '') return ''
  if (v instanceof Date) return Number.isNaN(+v) ? '' : fromUTC(v)
  if (typeof v === 'number') return v > 20000 && v < 80000 ? fromUTC(new Date(Math.round((v - 25569) * 864e5))) : ''
  const s = v.trim()
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(s)
  const r = m ? iso(+m[3], +m[2], +m[1]) : (m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)) ? m[0] : ''
  return r && isISODate(r) ? r : ''
}
export function cellTime(v: CellValue | undefined): string {
  if (v == null || v === '') return ''
  if (v instanceof Date) return v.toISOString().slice(11, 16)
  if (typeof v === 'number') {
    const min = Math.round((v % 1) * 1440)
    return v === 0 ? '' : `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
  }
  const m = /(\d{1,2})[:.](\d{2})(?!\d)/.exec(v.length > 8 ? v.slice(v.lastIndexOf(' ') + 1) : v)
  return m && !(m[1] === '00' && m[2] === '00') ? `${m[1].padStart(2, '0')}:${m[2]}` : ''
}

type Aliases = Record<string, string[]>
/** Başlık satırını bulur: en çok alanın eşleştiği satır (ilk 30 satır) */
function headerMap(row: CellValue[], aliases: Aliases): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [i, c] of row.entries()) {
    const t = normalizeText(cellText(c))
    if (!t) continue
    for (const [key, names] of Object.entries(aliases)) if (out[key] === undefined && names.includes(t)) out[key] = i
  }
  return out
}

const PDKS: Aliases = {
  card: ['kart no', 'kartno', 'kart numarasi', 'sicil no', 'sicil', 'personel no'],
  name: ['ad soyad', 'adi soyadi', 'adi ve soyadi', 'ad ve soyad', 'personel', 'personel adi', 'isim'],
  first: ['adi', 'ad'],
  last: ['soyadi', 'soyad'],
  date: ['tarih', 'gun tarih', 'giris tarihi'],
  entry: ['giris', 'giris saati', 'ilk giris', 'giris zamani'],
  exit: ['cikis', 'cikis saati', 'son cikis', 'cikis zamani'],
  status: ['durum', 'aciklama', 'durumu', 'devam durumu', 'izin', 'izin aciklamasi', 'izin turu'],
}
/** Perkotek "Kişi Bazında Giriş-Çıkış" raporu: düz tablo veya kişi başlıklı blok düzeni */
export function parsePdks(sheets: SheetData[]): PdksRow[] {
  const out: PdksRow[] = []
  for (const { rows } of sheets) {
    let h: Record<string, number> | null = null
    let card = ''
    let name = ''
    for (const r of rows) {
      const m = headerMap(r, PDKS)
      if (m.date !== undefined && (m.entry !== undefined || m.exit !== undefined || m.status !== undefined)) {
        h = m
        continue
      }
      const label = blockLabel(r)
      if (label.card) card = label.card
      if (label.name) name = label.name
      if (!h) continue
      const date = cellDate(r[h.date])
      if (!date) continue
      const rowName = h.name !== undefined ? cellText(r[h.name]) : [h.first, h.last].filter((i) => i !== undefined).map((i) => cellText(r[i])).join(' ').trim()
      const rowCard = h.card !== undefined ? cellText(r[h.card]) : ''
      const p: PdksRow = {
        cardNo: rowCard || (rowName && h.card === undefined && rowName !== name ? '' : card), name: rowName || name, date,
        entry: h.entry !== undefined ? cellTime(r[h.entry]) : '', exit: h.exit !== undefined ? cellTime(r[h.exit]) : '', status: h.status !== undefined ? cellText(r[h.status]) : '',
      }
      if (p.cardNo || p.name) out.push(p)
    }
  }
  if (!out.length) throw new Error('Dosyada PDKS tablosu bulunamadı. Tarih, Giriş, Çıkış ve Durum sütunlarını içeren bir rapor bekleniyor.')
  return out
}
function blockLabel(r: CellValue[]) {
  const out = { card: '', name: '' }
  const cells = r.map(cellText)
  for (const [i, c] of cells.entries()) {
    const [k, inline = ''] = c.split(/:(.*)/)
    const key = normalizeText(k)
    const kind = PDKS.card.includes(key) ? 'card' : PDKS.name.includes(key) ? 'name' : null
    if (kind) out[kind] = inline.trim() || cells.slice(i + 1).map((x) => x.replace(/^:/, '').trim()).find(Boolean) || ''
  }
  return out
}

const EMP: Aliases = {
  fullName: ['ad soyad', 'adi soyadi', 'adi ve soyadi', 'personel', 'personel adi', 'personel adi soyadi', 'isim soyisim'],
  first: ['ad', 'adi', 'isim'],
  last: ['soyad', 'soyadi', 'soyisim'],
  company: ['sube', 'sirket', 'sube adi', 'sirket adi', 'birim', 'isyeri'],
  position: ['gorev', 'gorevi', 'unvan', 'pozisyon', 'gorev unvan'],
  department: ['departman', 'bolum'],
  startDate: ['ise giris tarihi', 'ise giris', 'giris tarihi', 'ise baslama tarihi', 'baslama tarihi'],
  birthDate: ['dogum tarihi', 'dogum gunu'],
  phone: ['telefon', 'telefon no', 'cep telefonu', 'gsm'],
  tckn: ['tckn', 'tc', 'tc kimlik no', 't c kimlik no', 'kimlik no'],
  iban: ['iban', 'iban no'],
  netSalary: ['net maas', 'maas', 'net ucret', 'ucret'],
  pdksCardNo: ['kart no', 'pdks kart no', 'pdks no', 'sicil no'],
}
export function parseEmployees(sheets: SheetData[]): ImportRow[] {
  const main = sheets.find((s) => normalizeText(s.name) === 'ana personel')
  const out: ImportRow[] = []
  for (const { name, rows } of main ? [main] : sheets) {
    const scored = rows.slice(0, 30).map((r, i) => ({ i, h: headerMap(r, EMP) })).sort((a, b) => Object.keys(b.h).length - Object.keys(a.h).length)[0]
    if (!scored || Object.keys(scored.h).length < 2) continue
    const { i: hi, h } = scored
    if (h.fullName === undefined && h.first === undefined) continue
    const get = (r: CellValue[], k: string) => (h[k] === undefined ? null : r[h[k]])
    for (const [i, r] of rows.slice(hi + 1).entries()) {
      const fullName = h.fullName !== undefined ? cellText(get(r, 'fullName')) : `${cellText(get(r, 'first'))} ${cellText(get(r, 'last'))}`.trim()
      if (!fullName || /^(toplam|genel toplam)$/i.test(fullName)) continue
      const errors: string[] = []
      const salaryRaw = get(r, 'netSalary')
      const netSalary = salaryRaw instanceof Date ? null : parseNum(salaryRaw)
      if (cellText(salaryRaw) && netSalary == null) errors.push('Maaş okunamadı')
      const birthDate = cellDate(get(r, 'birthDate'))
      if (cellText(get(r, 'birthDate')) && !birthDate) errors.push('Doğum tarihi okunamadı')
      out.push({
        line: hi + i + 2, fullName, errors, netSalary, birthDate,
        company: cellText(get(r, 'company')) || (h.company === undefined && sheets.length > 1 && !main ? name : ''),
        position: cellText(get(r, 'position')), department: cellText(get(r, 'department')), startDate: cellDate(get(r, 'startDate')),
        phone: cellText(get(r, 'phone')), tckn: cellText(get(r, 'tckn')), iban: cellText(get(r, 'iban')), pdksCardNo: cellText(get(r, 'pdksCardNo')),
      })
    }
  }
  if (!out.length) throw new Error('Dosyada çalışan listesi bulunamadı. En az "Ad Soyad" ve "İşe Giriş Tarihi" sütunları gerekir.')
  return out
}

export async function writeXlsx(fileName: string, sheet: string, rows: Array<Array<string | number | null>>, opts: { moneyCols?: number[]; boldLast?: boolean } = {}) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(sheet.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.addRows(rows)
  ws.getRow(1).font = { bold: true }
  if (opts.boldLast) ws.getRow(rows.length).font = { bold: true }
  ws.columns.forEach((c, i) => {
    c.width = Math.min(40, Math.max(10, ...rows.map((r) => String(r[i] ?? '').length + 2)))
    if (opts.moneyCols?.includes(i)) c.numFmt = '#,##0.00'
  })
  download(fileName, (await wb.xlsx.writeBuffer()) as ArrayBuffer, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
/** Formül enjeksiyonuna karşı korumalı CSV (Excel TR: noktalı virgül + BOM) */
export function toCsv(rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => {
    let s = String(v)
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return `﻿${rows.map((r) => r.map(esc).join(';')).join('\r\n')}`
}
