import { IconArrowBackUp, IconCalculator, IconDeviceFloppy, IconFileImport, IconLock, IconLockOpen, IconSend, IconTrash, IconWand } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Badge, Button, Card, Checkbox, Code, Confirm, Input, Notice, Page, QueryView, Stat, Stats } from '@/components/ui/primitives'
import { NumberInput } from '@/components/ui/schema-form'
import { api, useCan, usePanel, usePNav } from '@/lib/app'
import { EFFECT, FLAG, PERIOD_STATUS } from '@/lib/labels'
import { cn, fmtDate, fmtDateTime, fmtNum, fmtPeriod } from '@/lib/utils'
import { isLeaveWritable } from '@/server/rules/leave'
import type { CellChange } from '@/server/modules/timesheets'
import { timesheetQuery, type TimesheetDetail } from './queries'
import { cellKey, type CellPatch, ReadonlyGrid, rect, type Sel, TimesheetGrid, useServerCells } from './TimesheetGrid'

export function TimesheetEditorPage({ uuid }: { uuid: string }) {
  const query = useQuery(timesheetQuery(uuid))
  // Sunucu verisi değişince (ör. içe aktarım) yerel taslak sıfırlanır; kendi kaydımız da buradan geçer
  return <QueryView query={query}>{(d) => <Editor key={uuid} data={d} />}</QueryView>
}

export const PeriodBadge = ({ status }: { status: TimesheetDetail['status'] }) => <Badge tone={PERIOD_STATUS[status].tone}>{PERIOD_STATUS[status].label}</Badge>

const selectedCount = (s: Sel) => {
  const b = rect(s)
  return (b.bottom - b.top + 1) * (b.right - b.left + 1)
}

function Editor({ data }: { data: TimesheetDetail }) {
  const nav = usePNav()
  const can = useCan()
  const inHr = usePanel() === 'hr'
  const editable = data.canEdit && inHr
  const server = useServerCells(data)
  const [pending, setPending] = useState<Map<string, CellPatch>>(new Map())
  const [history, setHistory] = useState<Array<Map<string, CellPatch>>>([])
  const [brush, setBrush] = useState<string | null | undefined>(undefined)
  const [sel, setSel] = useState<Sel | null>(null)
  const [onlyFlagged, setOnlyFlagged] = useState(false)

  const cell = useCallback((e: string, d: string) => {
    const s = server(e, d)
    const p = pending.get(cellKey(e, d))
    return p ? { ...s, ...p, flags: p.code !== undefined ? [] : s.flags } : s
  }, [server, pending])
  const dirty = useMemo(() => new Set(pending.keys()), [pending])

  const apply = (s: Sel, patch: CellPatch) => {
    const b = rect(s)
    const next = new Map(pending)
    const effect = data.codes.find((c) => c.code === patch.code)?.effect
    const isLeave = effect === 'PAID_LEAVE' || effect === 'UNPAID_LEAVE' || effect === 'REPORTED'
    let skipped = 0
    for (let r = b.top; r <= b.bottom; r++) {
      const e = data.employees[r]
      if (!e || (onlyFlagged && !data.dates.some((d) => cell(e.uuid, d.date).flags.length))) continue
      for (let c = b.left; c <= b.right; c++) {
        const d = data.dates[c].date
        if (d < e.startDate) continue
        // §6.4 — Pazar / resmi tatil / hafta tatili hücrelerine izin yazılmaz
        if (isLeave && !isLeaveWritable(d, cell(e.uuid, d).code)) {
          skipped++
          continue
        }
        const k = cellKey(e.uuid, d)
        const merged = { ...next.get(k), ...patch }
        const base = server(e.uuid, d)
        const same = (merged.code === undefined || (merged.code === base.code && !base.flags.length)) && (merged.overtimeHours === undefined || merged.overtimeHours === base.overtimeHours) && (merged.note === undefined || merged.note === base.note)
        if (same) next.delete(k)
        else next.set(k, merged)
      }
    }
    if (skipped && skipped === selectedCount(s)) toast.info('Tatil ve çıkış günlerine izin kodu yazılmaz.')
    setHistory((h) => [...h.slice(-49), pending])
    setPending(next)
  }
  const undo = () => {
    const last = history.at(-1)
    if (!last) return
    setPending(last)
    setHistory(history.slice(0, -1))
  }
  const save = useMutation({
    mutationFn: (batch: Map<string, CellPatch>) => api.timesheets.saveDays(data.uuid, [...batch].map(([k, p]): CellChange => {
      const [employeeUuid, date] = k.split('|')
      return { employeeUuid, date, ...p }
    })),
    onSuccess: (_, batch) => {
      toast.success('Puantaj kaydedildi')
      // Kayıt sürerken yapılan yeni değişiklikler korunur
      setPending((p) => new Map([...p].filter(([k, v]) => batch.get(k) !== v)))
      setHistory([])
    },
  })
  useBlocker({
    shouldBlockFn: () => pending.size > 0 && !window.confirm('Kaydedilmemiş puantaj değişiklikleri var. Sayfadan çıkılsın mı?'),
    enableBeforeUnload: () => pending.size > 0,
  })
  const act = <A extends unknown[], R>(fn: (...a: A) => Promise<R>, done: string | ((r: R) => void)) => async (...a: A) => {
    try {
      const r = await fn(...a)
      if (typeof done === 'string') toast.success(done)
      else done(r)
    } catch (e) {
      toast.error((e as Error).message)
      throw e
    }
  }
  const refresh = useMutation({ mutationFn: async (f: () => Promise<unknown>) => f() })
  const run = (f: () => Promise<unknown>) => refresh.mutateAsync(f)

  const one = sel && sel.r1 === sel.r2 && sel.c1 === sel.c2 ? { e: data.employees[sel.r1], d: data.dates[sel.c1] } : null
  const oneCell = one && cell(one.e.uuid, one.d.date)
  const selected = sel ? selectedCount(sel) : 0
  const blank = data.stats.empty
  const codes = data.codes.filter((c) => c.isActive)

  return (
    <Page title={<span className="flex flex-wrap items-center gap-2">{data.companyName} · {fmtPeriod(data.year, data.month)}<PeriodBadge status={data.status} /></span>}
      actions={inHr && <>
        {data.status === 'DRAFT' && data.canDelete && <Confirm variant="ghost" danger title="Puantaj silinsin mi?" desc="Dönemin tüm hücreleri ve maaş girdileri silinir. İzin kayıtları korunur." confirmLabel="Puantajı sil" onConfirm={() => run(act(async () => { await api.timesheets.remove(data.uuid); setPending(new Map()); setTimeout(() => nav('timesheets')) }, 'Puantaj silindi'))}><IconTrash />Sil</Confirm>}
        {data.status === 'DRAFT' && data.canImport && <Button variant="outline" onClick={() => nav(`timesheets/${data.uuid}/import`)}><IconFileImport />PDKS içe aktar</Button>}
        {can('payroll:list', data.companyUuid) && <Button variant="outline" onClick={() => nav(`timesheets/${data.uuid}/payroll`)}><IconCalculator />Maaş hesabı</Button>}
        {(data.status === 'SENT_TO_ADVISOR' || data.status === 'RECEIVED_BY_ADVISOR') && data.canSend && <Confirm variant="outline" title="Puantaj düzenlemeye açılsın mı?" desc="Durum Taslak’a döner ve mali müşavir puantajı göremez. Düzeltmeden sonra yeniden göndermeniz gerekir." confirmLabel="Düzenlemeye aç" onConfirm={() => run(act(() => api.timesheets.reopen(data.uuid), 'Puantaj düzenlemeye açıldı'))}><IconLockOpen />Düzenlemeye aç</Confirm>}
        {data.status === 'DRAFT' && data.canSend && <Confirm disabled={pending.size > 0} title="Mali müşavire gönderilsin mi?" desc={`${blank ? `${blank} boş hücre var; kodlanan gün 30’un altında kalan çalışanlarda maaştan kesilir. ` : ''}${data.stats.flagged ? `${data.stats.flagged} bayraklı hücre kontrol edilmedi. ` : ''}Gönderilen puantaj kilitlenir.`} confirmLabel="Gönder ve kilitle"
          onConfirm={() => run(act(() => api.timesheets.sendToAdvisor(data.uuid), (r) => r.mailed ? toast.success(`Puantaj gönderildi; ${r.to.join(', ')} için e-posta kaydı oluştu`) : toast.warning(`Puantaj gönderildi ancak e-posta oluşturulmadı: ${r.autoEmail ? 'müşavir e-postası tanımlı değil' : 'şirkette otomatik e-posta kapalı'}`)))}><IconSend />Mali müşavire gönder</Confirm>}
      </>}>
      <Stats>
        <Stat label="Çalışılan gün" value={data.stats.worked} hint={`${data.stats.employeeCount} çalışan`} /><Stat label="İzin" value={data.stats.leave} /><Stat label="Rapor" value={data.stats.reported} />
        <Stat label="Boş hücre" value={blank} tone={blank ? 'warn' : undefined} hint={blank ? 'Kesintiye yol açabilir' : undefined} /><Stat label="Bayraklı" value={data.stats.flagged} tone={data.stats.flagged ? 'warn' : undefined} /><Stat label="Doluluk" value={`%${fmtNum(data.stats.fill)}`} />
      </Stats>
      {inHr && !data.canEdit && data.status !== 'DRAFT' && <Notice tone="info"><span className="inline-flex items-center gap-1"><IconLock className="size-4" /></span> Puantaj kilitli. {data.sentAt && `${fmtDateTime(data.sentAt)} tarihinde ${data.sentByName} gönderdi.`} {data.status === 'COMPLETED' ? 'Bordrosu hazırlandığı için düzenlemeye açılamaz.' : 'Değişiklik için önce düzenlemeye açın.'}{data.advisorNote && <> Müşavir notu: “{data.advisorNote}”</>}</Notice>}

      {editable ? (
        <>
          <div className="sticky top-14 z-20 -mx-1 flex flex-col gap-2 rounded-lg border bg-surface p-2 shadow-sm max-sm:static">
            <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Kod paleti">
              {codes.map((c) => (
                <button key={c.uuid} type="button" title={`${c.label} — ${EFFECT[c.effect]}`} aria-pressed={brush === c.code} onClick={() => setBrush(brush === c.code ? undefined : c.code)}
                  className={cn('min-w-9 rounded px-2 py-1.5 text-xs font-semibold', `code-${c.color}`, brush === c.code && 'outline-2 outline-offset-1 outline-primary')}>{c.code}</button>
              ))}
              <button type="button" aria-pressed={brush === null} onClick={() => setBrush(brush === null ? undefined : null)} className={cn('rounded border px-2 py-1.5 text-xs', brush === null && 'outline-2 outline-offset-1 outline-primary')}>Temizle</button>
              <div className="ml-auto flex flex-wrap items-center gap-1">
                <Button size="sm" variant="ghost" disabled={!history.length} onClick={undo}><IconArrowBackUp />Geri al</Button>
                <Confirm size="sm" variant="outline" disabled={pending.size > 0} title="Boş hücreler doldurulsun mu?" desc="Bugüne kadarki boş günler iş günü N, Pazar H, resmi tatil T olarak doldurulur. Bayraklı günlere ve izinlere dokunulmaz." confirmLabel="Boşları doldur" onConfirm={() => run(act(() => api.timesheets.fillEmpty(data.uuid), (n) => { toast.success(`${n} hücre dolduruldu`) }))}><IconWand />Boşları doldur</Confirm>
                <Button size="sm" disabled={!pending.size || save.isPending} onClick={() => save.mutate(pending)}><IconDeviceFloppy />{pending.size ? `${pending.size} değişikliği kaydet` : 'Kaydedildi'}</Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
              <span>{brush !== undefined ? `Fırça: ${brush ?? 'temizle'} — hücrelere tıklayın veya sürükleyin.` : 'Hücre seçip kodu yazın (ör. N, Yİ). Sürükleme ve Shift+ok çoklu seçer, Delete temizler, Ctrl+Z geri alır, Ctrl+S kaydeder.'}</span>
              <label className="flex items-center gap-1.5"><Checkbox checked={onlyFlagged} onChange={(e) => { setOnlyFlagged(e.target.checked); setSel(null) }} />Yalnızca bayraklı satırlar</label>
            </div>
          </div>
          <TimesheetGrid data={data} cell={cell} dirty={dirty} editable sel={sel} setSel={setSel} onlyFlagged={onlyFlagged}
            onCommit={(s) => brush !== undefined && apply(s, { code: brush })} onType={(code) => sel && apply(sel, { code })} onUndo={undo} onSave={() => pending.size && !save.isPending && save.mutate(pending)} />
          {one && oneCell ? (
            <Card title={`${one.e.fullName} · ${fmtDate(one.d.date)}`}>
              <div className="flex flex-wrap items-end gap-4">
                <div><p className="mb-1 text-[13px] text-ink-2">Kod</p>{oneCell.code ? <Code code={oneCell.code} color={data.codes.find((c) => c.code === oneCell.code)?.color} /> : 'Boş'}</div>
                <label className="text-[13px] text-ink-2">Fazla mesai (saat)<NumberInput key={`o${one.e.uuid}${one.d.date}`} className="mt-1 w-28" value={oneCell.overtimeHours || null} disabled={one.d.date < one.e.startDate} onChange={(v) => apply(sel!, { overtimeHours: Math.max(0, Math.min(24, v ?? 0)) })} /></label>
                <label className="min-w-52 flex-1 text-[13px] text-ink-2">Not<Input key={`n${one.e.uuid}${one.d.date}`} className="mt-1" value={oneCell.note} disabled={one.d.date < one.e.startDate} onChange={(e) => apply(sel!, { note: e.target.value })} /></label>
                {oneCell.flags.length > 0 && <div className="flex flex-wrap gap-1">{oneCell.flags.map((f) => <Badge key={f} tone="warn">{FLAG[f]}</Badge>)}</div>}
              </div>
            </Card>
          ) : selected > 1 && <p className="text-ink-2">{selected} hücre seçili</p>}
        </>
      ) : <ReadonlyGrid data={data} />}

      <Legend codes={codes} />
      {data.imports.length > 0 && <Card title="PDKS içe aktarımları"><ul className="flex flex-col gap-1">{data.imports.map((i) => <li key={i.uuid}>{fmtDateTime(i.createdAt)} — {i.fileName} <span className="text-ink-3">({i.matchedCount} kişi uygulandı, {i.unmatchedCount} kişi atlandı, {i.importedByName})</span></li>)}</ul></Card>}
    </Page>
  )
}

export const Legend = ({ codes }: { codes: TimesheetDetail['codes'] }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-2">
    {codes.map((c) => <span key={c.uuid} className="inline-flex items-center gap-1.5"><Code code={c.code} color={c.color} />{c.label}</span>)}
    <span className="inline-flex items-center gap-1.5"><span className="inline-block size-4 rounded-sm ring-2 ring-warn ring-inset" />Kontrol bekliyor</span>
    <span className="inline-flex items-center gap-1.5"><span className="inline-block size-1.5 rounded-full bg-info" />Mesai / not</span>
  </div>
)
