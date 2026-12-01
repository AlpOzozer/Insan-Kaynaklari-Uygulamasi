import { IconFileImport, IconPlus } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { DataTable } from '@/components/ui/data-table'
import { Button, Card, Empty, Page, QueryView, Select } from '@/components/ui/primitives'
import { SchemaForm } from '@/components/ui/schema-form'
import { useCompanyOptions } from '@/features/companies/queries'
import { api, useCan, useCompanyScope, usePanel, usePNav } from '@/lib/app'
import { PERIOD_STATUS } from '@/lib/labels'
import { cn, fmtDate, fmtNum, fmtPeriod, MONTHS } from '@/lib/utils'
import { shiftMonth, today } from '@/server/rules/dates'
import type { PeriodStatus } from '@/server/types'
import { PeriodBadge } from './TimesheetEditorPage'
import { timesheetStatsQuery, timesheetsQuery } from './queries'

const TITLES: Record<string, string> = { hr: 'Puantaj', 'hr-manager': 'Puantaj Durumu', accounting: 'Puantaj', advisor: 'Gelen Puantajlar' }
export function TimesheetsPage() {
  const panel = usePanel()
  const query = useQuery(timesheetsQuery({ companyUuid: useCompanyScope() }))
  const nav = usePNav()
  const can = useCan()
  const [status, setStatus] = useState('')
  const [period, setPeriod] = useState('')
  const [company, setCompany] = useState('')
  return (
    <Page title={TITLES[panel]} actions={panel === 'hr' && <>
      {can('timesheets:import') && <Button variant="outline" onClick={() => nav('timesheets/import')}><IconFileImport />PDKS raporu yükle</Button>}
      {can('timesheets:create') && <Button onClick={() => nav('timesheets/create')}><IconPlus />Yeni dönem</Button>}
    </>}>
      {panel === 'hr-manager' && <StatusMatrix />}
      <QueryView query={query}>{(all) => {
        const key = (p: (typeof all)[number]) => `${p.year}-${p.month}`
        const rows = all.filter((p) => (!status || p.status === status) && (!period || key(p) === period) && (!company || p.companyName === company))
        const companies = [...new Set(all.map((p) => p.companyName))].sort()
        return <DataTable rows={rows} rowKey={(p) => p.uuid} onRow={(p) => nav(`timesheets/${p.uuid}`)} empty={panel === 'advisor' ? 'Gönderilmiş puantaj yok' : 'Puantaj dönemi yok'}
          toolbar={<>
            <Select aria-label="Dönem" className="w-auto" value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="Tüm dönemler" options={[...new Map(all.map((p) => [key(p), { value: key(p), label: fmtPeriod(p.year, p.month) }])).values()]} />
            <Select aria-label="Durum" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Tüm durumlar" options={(Object.keys(PERIOD_STATUS) as PeriodStatus[]).filter((s) => panel !== 'advisor' || s !== 'DRAFT').map((s) => ({ value: s, label: PERIOD_STATUS[s].label }))} />
            {companies.length > 1 && <Select aria-label="Şirket" className="w-auto" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Tüm şirketler" options={companies.map((c) => ({ value: c, label: c }))} />}
          </>}
          cols={[
            { key: 'p', header: 'Dönem', sort: (p) => p.year * 100 + p.month, cell: (p) => <span className="font-medium">{fmtPeriod(p.year, p.month)}</span> }, { key: 'c', header: 'Şirket', sort: (p) => p.companyName, cell: (p) => p.companyName },
            { key: 's', header: 'Durum', sort: (p) => PERIOD_STATUS[p.status].label, cell: (p) => <PeriodBadge status={p.status} /> }, { key: 'e', header: 'Çalışan', align: 'right', sort: (p) => p.stats.employeeCount, cell: (p) => p.stats.employeeCount },
            { key: 'w', header: 'Çalışılan gün', align: 'right', sort: (p) => p.stats.worked, cell: (p) => p.stats.worked }, { key: 'b', header: 'Boş', align: 'right', sort: (p) => p.stats.empty, cell: (p) => <span className={cn(p.stats.empty > 0 && 'font-semibold text-warn')}>{p.stats.empty}</span> },
            { key: 'o', header: 'Fazla mesai', align: 'right', cell: (p) => `${fmtNum(p.stats.overtime)} sa` }, { key: 'f', header: 'Doluluk', align: 'right', sort: (p) => p.stats.fill, cell: (p) => `%${fmtNum(p.stats.fill)}` }, { key: 'g', header: 'Gönderim', cell: (p) => fmtDate(p.sentAt) },
          ]} />
      }}</QueryView>
    </Page>
  )
}

/** Şirket × son 6 ay durum tablosu (salt izleme) */
function StatusMatrix() {
  const query = useQuery(timesheetsQuery())
  const nav = usePNav()
  const companies = useCompanyOptions()
  const [y, m] = today().split('-').map(Number)
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(y, m, i - 5))
  return (
    <Card title="Son 6 ay" pad={false}>
      <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b text-xs text-ink-2"><th className="px-3 py-2 font-medium">Şirket</th>{months.map((k) => <th key={k.month} className="px-3 py-2 font-medium whitespace-nowrap">{fmtPeriod(k.year, k.month)}</th>)}</tr></thead>
        <tbody>{companies.map((c) => <tr key={c.value} className="border-b last:border-0"><th scope="row" className="px-3 py-2 font-medium whitespace-nowrap">{c.label}</th>{months.map((k) => {
          const p = query.data?.find((x) => x.companyUuid === c.value && x.year === k.year && x.month === k.month)
          return <td key={k.month} className="px-3 py-2">{p ? <button type="button" onClick={() => nav(`timesheets/${p.uuid}`)}><PeriodBadge status={p.status} /></button> : <span className="text-xs text-ink-3">Açılmadı</span>}</td>
        })}</tr>)}</tbody></table></div>
      {!companies.length && <Empty title="Şirket yok" />}
    </Card>
  )
}

export function TimesheetCreatePage() {
  const nav = usePNav()
  const scope = useCompanyScope()
  const companies = useCompanyOptions()
  const [y, m] = today().split('-').map(Number)
  const existing = useQuery(timesheetStatsQuery({ year: y, month: m })).data
  const create = useMutation({ mutationFn: api.timesheets.create })
  type F = { companyUuid: string; year: string; month: string }
  return (
    <Page title="Yeni puantaj dönemi" desc="Bu ay aktif olan çalışanlar satır olarak eklenir; kayıtlı izinler ve çıkışlar otomatik yazılır.">
      {companies.length > 0 && existing && <Card className="max-w-xl"><SchemaForm<F> submitLabel="Dönemi aç" onCancel={() => nav('timesheets')} schema={z.object({ companyUuid: z.string().min(1, 'Şirket seçin'), year: z.string(), month: z.string() })}
        defaultValues={{ companyUuid: scope ?? (companies.length === 1 ? companies[0].value : ''), year: String(y), month: String(m) }}
        fields={[
          { name: 'companyUuid', label: 'Şirket', type: 'select', placeholder: 'Seçin', options: companies, wide: true }, { name: 'year', label: 'Yıl', type: 'select', options: [y - 1, y, y + 1].map((x) => ({ value: String(x), label: String(x) })) },
          { name: 'month', label: 'Ay', type: 'select', options: MONTHS.map((x, i) => ({ value: String(i + 1), label: x })) },
        ]} onSubmit={async (v) => { const id = await create.mutateAsync({ companyUuid: v.companyUuid, year: Number(v.year), month: Number(v.month) }); toast.success('Puantaj dönemi açıldı'); await nav(`timesheets/${id}`) }} /></Card>}
    </Page>
  )
}
