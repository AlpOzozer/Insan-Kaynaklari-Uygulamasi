import { memo, type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FLAG } from '@/lib/labels'
import { cn, fmtNum } from '@/lib/utils'
import type { PdksFlag } from '@/server/types'
import type { TimesheetDetail } from './queries'

export interface CellState { code: string | null; overtimeHours: number; note: string; flags: PdksFlag[] }
export type CellPatch = Partial<Pick<CellState, 'code' | 'overtimeHours' | 'note'>>
export const cellKey = (e: string, d: string) => `${e}|${d}`
export const EMPTY_CELL: CellState = { code: null, overtimeHours: 0, note: '', flags: [] }
const DOW = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct']

export interface Sel { r1: number; c1: number; r2: number; c2: number }
export const rect = (s: Sel) => ({ top: Math.min(s.r1, s.r2), bottom: Math.max(s.r1, s.r2), left: Math.min(s.c1, s.c2), right: Math.max(s.c1, s.c2) })

interface Props {
  data: TimesheetDetail
  cell: (e: string, d: string) => CellState
  dirty: Set<string>
  editable: boolean
  sel: Sel | null
  setSel: (s: Sel | null) => void
  /** Sürükleme bittiğinde (fırça etkinse boyamak için) */
  onCommit?: (s: Sel) => void
  onType?: (code: string | null) => void
  onUndo?: () => void
  onSave?: () => void
  onlyFlagged?: boolean
}

export function TimesheetGrid({ data, cell, dirty, editable, sel, setSel, onCommit, onType, onUndo, onSave, onlyFlagged }: Props) {
  const colors = useMemo(() => new Map(data.codes.map((c) => [c.code, c])), [data.codes])
  const codes = useMemo(() => data.codes.filter((c) => c.isActive).map((c) => c.code), [data.codes])
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<Sel | null>(null)
  const buf = useRef({ text: '', timer: 0 })
  const typeRef = useRef(onType)
  typeRef.current = onType
  const saveRef = useRef(onSave)
  saveRef.current = onSave
  const rows = data.employees

  /** Bekleyen tam kodu (ör. Yİ'ye uzayabilecek Y) şimdi uygular */
  const flush = () => {
    const { text, timer } = buf.current
    window.clearTimeout(timer)
    buf.current = { text: '', timer: 0 }
    if (codes.includes(text)) typeRef.current?.(text)
  }

  const at = (e: PointerEvent) => {
    const t = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-r]')
    return t ? { r: Number(t.dataset.r), c: Number(t.dataset.c) } : null
  }
  const down = (e: PointerEvent) => {
    if (!editable || e.button !== 0) return
    const p = at(e)
    if (!p) return
    flush()
    // Dokunmatikte kaydırma çalışsın: sürükleyerek seçim yalnızca fare/kalemde
    if (e.pointerType !== 'touch') e.preventDefault()
    wrap.current?.focus({ preventScroll: true })
    const s = e.shiftKey && sel ? { ...sel, r2: p.r, c2: p.c } : { r1: p.r, c1: p.c, r2: p.r, c2: p.c }
    drag.current = s
    setSel(s)
    if (e.pointerType === 'touch') {
      drag.current = null
      onCommit?.(s)
    }
  }
  const move = (e: PointerEvent) => {
    if (!drag.current) return
    const p = at(e)
    if (!p || (p.r === drag.current.r2 && p.c === drag.current.c2)) return
    drag.current = { ...drag.current, r2: p.r, c2: p.c }
    setSel(drag.current)
  }
  const commit = useRef(onCommit)
  commit.current = onCommit
  useEffect(() => {
    const up = () => {
      const s = drag.current
      drag.current = null
      if (s) commit.current?.(s)
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [])

  const key = (e: React.KeyboardEvent) => {
    if (!editable) return
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      flush()
      return onUndo?.()
    }
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault()
      flush()
      // Boşaltılan kod duruma işlendikten sonra kaydet
      return void setTimeout(() => saveRef.current?.())
    }
    if (mod || e.altKey) return
    if (e.key.length > 1 && e.key !== 'Shift') flush()
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
    if (d) {
      e.preventDefault()
      const s = sel ?? { r1: 0, c1: 0, r2: 0, c2: 0 }
      const r = Math.max(0, Math.min(rows.length - 1, s.r2 + d[0]))
      const c = Math.max(0, Math.min(data.dates.length - 1, s.c2 + d[1]))
      setSel(e.shiftKey ? { ...s, r2: r, c2: c } : { r1: r, c1: c, r2: r, c2: c })
      wrap.current?.querySelector(`[data-r="${r}"][data-c="${c}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      return
    }
    if (!sel) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      return onType?.(null)
    }
    if (e.key === 'Escape') return setSel(null)
    if (e.key.length !== 1 || !/\p{L}/u.test(e.key)) return
    e.preventDefault()
    // Çok harfli kodlar (Yİ, RÇ, DB…) art arda yazılır. Y gibi başka kodun öneki olan kod
    // hemen uygulanmaz; yoksa tatil hücrelerinde yanlışlıkla Y (kesinti) kalır.
    const ch = e.key.toLocaleUpperCase('tr')
    if (buf.current.text && !codes.some((c) => c.startsWith(buf.current.text + ch))) flush()
    const text = buf.current.text + ch
    window.clearTimeout(buf.current.timer)
    if (!codes.some((c) => c.startsWith(text))) return
    buf.current = { text, timer: 0 }
    if (codes.some((c) => c !== text && c.startsWith(text))) buf.current.timer = window.setTimeout(flush, 600)
    else flush()
  }

  const box = sel && rect(sel)
  const visible = useMemo(
    () => rows.map((e, i) => ({ e, i })).filter(({ e }) => !onlyFlagged || data.dates.some((d) => cell(e.uuid, d.date).flags.length)),
    [rows, onlyFlagged, data.dates, cell],
  )
  return (
    <div ref={wrap} tabIndex={editable ? 0 : undefined} role="grid" aria-label="Puantaj ızgarası" aria-readonly={!editable} onKeyDown={key} onBlur={flush} onPointerDown={down} onPointerMove={move}
      className="max-h-[70dvh] overflow-auto rounded-lg border bg-surface outline-offset-0 select-none">
      <table className="border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            <th className="sticky top-0 left-0 z-20 min-w-36 border-r border-b bg-surface px-2 py-1.5 text-left font-medium sm:min-w-44">Çalışan</th>
            {data.dates.map((d) => (
              <th key={d.date} title={d.holiday ?? undefined} className={cn('sticky top-0 z-10 min-w-8 border-b bg-surface px-0.5 py-1 text-center font-medium', (d.sunday || d.holiday) && 'bg-surface-2', d.holiday && 'text-danger')}>
                {Number(d.date.slice(8))}<span className="block text-[10px] font-normal text-ink-3">{DOW[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</span>
              </th>
            ))}
            <th className="sticky top-0 z-10 border-b border-l bg-surface px-2 font-medium" title="Çalışılan güne sayılan">Çal.</th>
            <th className="sticky top-0 z-10 border-b bg-surface px-2 font-medium">Boş</th>
            <th className="sticky top-0 z-10 border-b bg-surface px-2 font-medium" title="Fazla mesai saati">FM</th>
          </tr>
        </thead>
        <tbody>
          {visible.map(({ e, i }) => {
            const cells = data.dates.map((d) => cell(e.uuid, d.date))
            const inBox = box && i >= box.top && i <= box.bottom
            return <Row key={e.uuid} r={i} e={e} dates={data.dates} cells={cells} colors={colors} dirty={dirty} left={inBox ? box.left : -1} right={inBox ? box.right : -1} editable={editable}
              sig={`${cells.map((c, k) => `${c.code}${c.overtimeHours}${c.note ? 1 : 0}${c.flags.length}${dirty.has(cellKey(e.uuid, data.dates[k].date)) ? 1 : 0}`).join()}|${inBox ? `${box.left}-${box.right}` : ''}|${editable}`} />
          })}
        </tbody>
      </table>
      {!visible.length && <p className="p-6 text-center text-ink-2">{onlyFlagged ? 'Bayraklı hücre kalmadı.' : 'Bu dönemde çalışan yok.'}</p>}
    </div>
  )
}

interface RowProps {
  r: number
  e: TimesheetDetail['employees'][number]
  dates: TimesheetDetail['dates']
  cells: CellState[]
  colors: Map<string, TimesheetDetail['codes'][number]>
  dirty: Set<string>
  left: number
  right: number
  editable: boolean
  sig: string
}
const Row = memo(function Row({ r, e, dates, cells, colors, dirty, left, right, editable }: RowProps) {
  let worked = 0
  let empty = 0
  let ot = 0
  for (const [i, c] of cells.entries()) {
    ot += c.overtimeHours
    if (c.code) worked += colors.get(c.code)?.countsAsWorkedDay ? 1 : 0
    else if (dates[i].date >= e.startDate) empty++
  }
  return (
    <tr>
      <th scope="row" className="sticky left-0 z-10 max-w-36 border-r border-b bg-surface px-2 py-1 text-left font-medium sm:max-w-52">
        <span className="block truncate" title={e.fullName}>{e.fullName}</span>
        <span className="block truncate text-[10px] font-normal text-ink-3">{e.position}</span>
      </th>
      {dates.map((d, i) => {
        const c = cells[i]
        const before = d.date < e.startDate
        const col = c.code ? colors.get(c.code) : undefined
        const selected = i >= left && i <= right
        const tip = [c.code && `${c.code} — ${col?.label ?? ''}`, c.overtimeHours ? `Fazla mesai ${fmtNum(c.overtimeHours)} sa` : '', c.note, ...c.flags.map((f) => FLAG[f]), before ? 'İşe girişten önce' : '', d.holiday].filter(Boolean).join(' · ')
        return (
          <td key={d.date} data-r={r} data-c={i} title={tip} role="gridcell" aria-selected={selected}
            className={cn('relative h-8 border-b border-line p-px text-center', editable && 'cursor-cell', before && 'hatch', !c.code && !before && (d.sunday || d.holiday) && 'bg-surface-2', selected && 'outline-2 -outline-offset-2 outline-primary')}>
            <span className={cn('flex h-full min-w-7 items-center justify-center rounded-sm font-semibold', col && `code-${col.color}`, c.code && !col && 'code-gray', c.flags.length > 0 && 'ring-2 ring-warn ring-inset')}>
              {c.code ?? (c.flags.length ? <span className="text-warn">!</span> : '')}
            </span>
            {(c.overtimeHours > 0 || c.note) && <span className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-info" />}
            {dirty.has(cellKey(e.uuid, d.date)) && <span className="absolute bottom-0.5 left-1/2 h-0.5 w-3 -translate-x-1/2 rounded bg-primary" />}
          </td>
        )
      })}
      <td className="border-b border-l px-2 text-right tabular-nums">{worked}</td>
      <td className={cn('border-b px-2 text-right tabular-nums', empty > 0 && 'font-semibold text-warn')}>{empty}</td>
      <td className="border-b px-2 text-right tabular-nums">{ot ? fmtNum(ot) : ''}</td>
    </tr>
  )
}, (a, b) => a.sig === b.sig && a.r === b.r && a.e.fullName === b.e.fullName && a.colors === b.colors)

/** Sunucudaki hücrelerin hızlı erişim fonksiyonu */
export function useServerCells(data: TimesheetDetail) {
  const map = useMemo(() => new Map(data.days.map((d) => [cellKey(d.employeeUuid, d.date), { code: d.code, overtimeHours: d.overtimeHours, note: d.note, flags: d.flags ?? [] } satisfies CellState])), [data.days])
  return useCallback((e: string, d: string): CellState => map.get(cellKey(e, d)) ?? EMPTY_CELL, [map])
}

export function ReadonlyGrid({ data }: { data: TimesheetDetail }) {
  const cell = useServerCells(data)
  const [none] = useState(() => new Set<string>())
  return <TimesheetGrid data={data} cell={cell} dirty={none} editable={false} sel={null} setSel={() => undefined} />
}
