import { IconCheck, IconDownload, IconInbox } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/ui/data-table'
import { Button, Card, Dialog, Page, QueryView, Select, Stat, Stats, Textarea } from '@/components/ui/primitives'
import { PeriodBadge, Legend } from '@/features/timesheets/TimesheetEditorPage'
import { ReadonlyGrid } from '@/features/timesheets/TimesheetGrid'
import { timesheetQuery, timesheetsQuery, type TimesheetDetail } from '@/features/timesheets/queries'
import { api, usePNav } from '@/lib/app'
import { writeXlsx } from '@/lib/excel'
import { cn, fmtDate, fmtDateTime, fmtNum, fmtPeriod } from '@/lib/utils'

export function AdvisorTimesheetPage({ uuid }: { uuid: string }) {
  const query = useQuery(timesheetQuery(uuid))
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const receive = useMutation({ mutationFn: () => api.timesheets.receive(uuid), onSuccess: () => toast.success('Puantaj teslim alındı') })
  const complete = useMutation({ mutationFn: () => api.timesheets.complete(uuid, note), onSuccess: () => { toast.success('Bordro hazırlandı olarak işaretlendi'); setOpen(false) } })
  return <QueryView query={query}>{(d) => (
    <Page title={<span className="flex flex-wrap items-center gap-2">{d.companyName} · {fmtPeriod(d.year, d.month)}<PeriodBadge status={d.status} /></span>} actions={<>
      <Button variant="outline" onClick={() => exportGrid(d)}><IconDownload />Excel</Button>
      {d.canProcess && d.status === 'SENT_TO_ADVISOR' && <Button disabled={receive.isPending} onClick={() => receive.mutate()}><IconInbox />Teslim al</Button>}
      {d.canProcess && (d.status === 'SENT_TO_ADVISOR' || d.status === 'RECEIVED_BY_ADVISOR') && <Button variant={d.status === 'SENT_TO_ADVISOR' ? 'outline' : 'primary'} onClick={() => setOpen(true)}><IconCheck />Bordro hazırlandı</Button>}
    </>}>
      <Stats><Stat label="Çalışan" value={d.stats.employeeCount} /><Stat label="Çalışılan gün" value={d.stats.worked} /><Stat label="İzin" value={d.stats.leave} /><Stat label="Rapor" value={d.stats.reported} /><Stat label="Fazla mesai" value={`${fmtNum(d.stats.overtime)} sa`} /><Stat label="Boş hücre" value={d.stats.empty} tone={d.stats.empty ? 'warn' : undefined} /></Stats>
      <Card title="Süreç"><ol className="grid gap-4 sm:grid-cols-3">{([['Gönderildi', d.sentAt, d.sentByName], ['Teslim alındı', d.receivedAt, ''], ['Bordro hazır', d.completedAt, '']] as const).map(([l, at, by]) => (
        <li key={l} className="flex items-start gap-2.5"><span className={cn('mt-1 size-3 shrink-0 rounded-full border-2', at ? 'border-primary bg-primary' : 'border-line')} /><div><p className={cn('font-medium', !at && 'text-ink-3')}>{l}</p><p className="text-xs text-ink-2">{at ? fmtDateTime(at) : 'Bekliyor'}{at && by ? ` · ${by}` : ''}</p></div></li>
      ))}</ol>{d.advisorNote && <p className="mt-3 border-t pt-3"><span className="text-ink-2">Müşavir notu: </span>{d.advisorNote}</p>}</Card>
      <ReadonlyGrid data={d} />
      <Legend codes={d.codes} />
      <Dialog open={open} onOpenChange={setOpen} title="Bordro hazırlandı olarak işaretle" desc="Bu son durumdur; puantaj bir daha düzenlemeye açılamaz.">
        <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Müşavir notu (isteğe bağlı)<Textarea value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Vazgeç</Button><Button disabled={complete.isPending} onClick={() => complete.mutate()}>Bordro hazırlandı</Button></div>
      </Dialog>
    </Page>
  )}</QueryView>
}
function exportGrid(d: TimesheetDetail) {
  const map = new Map(d.days.map((x) => [`${x.employeeUuid}|${x.date}`, x]))
  return writeXlsx(`puantaj-${d.year}-${String(d.month).padStart(2, '0')}.xlsx`, 'Puantaj', [
    ['Çalışan', 'Görev', ...d.dates.map((x) => String(Number(x.date.slice(8)))), 'Fazla mesai (sa)'],
    ...d.employees.map((e) => {
      const days = d.dates.map((x) => map.get(`${e.uuid}|${x.date}`))
      return [e.fullName, e.position, ...days.map((x) => x?.code ?? ''), days.reduce((s, x) => s + (x?.overtimeHours ?? 0), 0)]
    }),
  ])
}

export function AdvisorReportsPage() {
  const query = useQuery(timesheetsQuery())
  const nav = usePNav()
  const [f, setF] = useState('')
  return (
    <Page title="Bordro Raporları">
      <QueryView query={query}>{(all) => {
        const done = all.filter((p) => p.status === 'COMPLETED')
        const rows = f === 'done' ? done : f === 'open' ? all.filter((p) => p.status !== 'COMPLETED') : all
        return <>
          <Stats><Stat label="Tamamlanan dönem" value={done.length} /><Stat label="Bekleyen dönem" value={all.length - done.length} tone={all.length > done.length ? 'warn' : undefined} /></Stats>
          <DataTable rows={rows} rowKey={(p) => p.uuid} onRow={(p) => nav(`timesheets/${p.uuid}`)} empty="Rapor yok"
            toolbar={<><Select aria-label="Durum" className="w-auto" value={f} onChange={(e) => setF(e.target.value)} placeholder="Tüm dönemler" options={[{ value: 'done', label: 'Tamamlanan' }, { value: 'open', label: 'Bekleyen' }]} />
              <Button size="sm" variant="outline" className="ml-auto" disabled={!rows.length} onClick={() => writeXlsx('bordro-raporu.xlsx', 'Bordro', [['Dönem', 'Şirket', 'Çalışan', 'Çalışılan gün', 'İzin', 'Rapor', 'Fazla mesai', 'Gönderim', 'Tamamlanma', 'Not'], ...rows.map((p) => [fmtPeriod(p.year, p.month), p.companyName, p.stats.employeeCount, p.stats.worked, p.stats.leave, p.stats.reported, p.stats.overtime, fmtDate(p.sentAt), fmtDate(p.completedAt), p.advisorNote ?? ''])])}><IconDownload />Excel</Button></>}
            cols={[
              { key: 'p', header: 'Dönem', sort: (p) => p.year * 100 + p.month, cell: (p) => <span className="font-medium">{fmtPeriod(p.year, p.month)}</span> }, { key: 'c', header: 'Şirket', sort: (p) => p.companyName, cell: (p) => p.companyName }, { key: 's', header: 'Durum', cell: (p) => <PeriodBadge status={p.status} /> },
              { key: 'e', header: 'Çalışan', align: 'right', cell: (p) => p.stats.employeeCount }, { key: 'w', header: 'Çalışılan gün', align: 'right', cell: (p) => p.stats.worked }, { key: 'r', header: 'Rapor', align: 'right', cell: (p) => p.stats.reported }, { key: 'o', header: 'Fazla mesai', align: 'right', cell: (p) => `${fmtNum(p.stats.overtime)} sa` },
              { key: 'g', header: 'Gönderim', cell: (p) => fmtDate(p.sentAt) }, { key: 't', header: 'Tamamlanma', cell: (p) => fmtDate(p.completedAt) }, { key: 'n', header: 'Not', cell: (p) => p.advisorNote },
            ]} />
        </>
      }}</QueryView>
    </Page>
  )
}
