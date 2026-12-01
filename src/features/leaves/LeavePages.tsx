import { IconPlus, IconTrash } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Code, Confirm, Page, QueryView, Select, Stat, Stats, Tabs } from '@/components/ui/primitives'
import { FormDialog, NumberInput } from '@/components/ui/schema-form'
import { codesQuery } from '@/features/definitions/queries'
import { useCompanyOptions } from '@/features/companies/queries'
import { employeesQuery, useEmployeeOptions } from '@/features/employees/queries'
import { api, PLink, useCan, useCompanyScope } from '@/lib/app'
import { CREDIT_TYPE, opts } from '@/lib/labels'
import { cn, fmtDate, fmtNum } from '@/lib/utils'
import type { CreditRow, LeaveInput, LeaveRow } from '@/server/modules/leaves'
import { today } from '@/server/rules/dates'
import { leaveWorkDays } from '@/server/rules/leave'
import type { CreditLeaveEntry, LeaveType } from '@/server/types'
import { balancesQuery, creditBalancesQuery, creditLeavesQuery, creditStatsQuery, leaveStatsQuery, leaveTypesQuery, leavesQuery, notifyLocked } from './queries'

const leaveSchema = z.object({ employeeUuid: z.string().min(1, 'Çalışan seçin'), leaveTypeUuid: z.string().min(1, 'İzin türü seçin'), startDate: z.string().min(1, 'Başlangıç girin'), endDate: z.string().min(1, 'Bitiş girin'), note: z.string() })
  .refine((v) => v.endDate >= v.startDate, { path: ['endDate'], message: 'Başlangıçtan önce olamaz' })

export function LeaveRecordsListPage() {
  const scope = useCompanyScope()
  const query = useQuery(leavesQuery({ companyUuid: scope }))
  const stats = useQuery(leaveStatsQuery({ companyUuid: scope })).data
  const types = useQuery(leaveTypesQuery()).data ?? []
  const people = useQuery(employeesQuery({ companyUuid: scope })).data ?? []
  const employees = useEmployeeOptions(scope)
  const can = useCan()
  const [edit, setEdit] = useState<LeaveRow | 'new' | null>(null)
  const [type, setType] = useState('')
  const save = useMutation({ mutationFn: (v: LeaveInput) => (edit === 'new' ? api.leaves.create(v) : api.leaves.update((edit as LeaveRow).uuid, v)), onSuccess: (r) => notifyLocked(r, 'İzin kaydedildi') })
  const del = useMutation({ mutationFn: (u: string) => api.leaves.remove(u), onSuccess: (r) => notifyLocked(r, 'İzin silindi') })
  return (
    <Page title="İzin Kayıtları" desc="Kayıtlar taslak puantaja otomatik yansır; puantajda boyanan izinler de burada görünür." actions={can('leaves:create') && <Button onClick={() => setEdit('new')}><IconPlus />Yeni izin</Button>}>
      <Stats>
        <Stat label="Bugün izinde" value={stats?.onLeaveToday.length ?? '—'} />
        <Stat label="Bu ay toplam izin günü" value={stats?.daysThisMonth ?? '—'} />
        <Stat label="Bakiyesi eksi olan" value={stats?.negative ?? '—'} tone={stats?.negative ? 'danger' : undefined} />
      </Stats>
      <QueryView query={query}>
        {(all) => (
          <DataTable rows={all.filter((l) => !type || l.leaveTypeUuid === type)} rowKey={(l) => l.uuid} search={(l) => `${l.employeeName} ${l.typeName} ${l.companyName}`} empty="İzin kaydı yok" onRow={can('leaves:update') ? setEdit : undefined}
            toolbar={<Select aria-label="İzin türü" className="w-auto" value={type} onChange={(e) => setType(e.target.value)} placeholder="Tüm türler" options={types.map((t) => ({ value: t.uuid, label: t.name }))} />}
            cols={[
              { key: 'n', header: 'Çalışan', sort: (l) => l.employeeName, cell: (l) => <PLink to={`employees/${l.employeeUuid}`}>{l.employeeName}</PLink> },
              { key: 'c', header: 'Şirket', cell: (l) => l.companyName },
              { key: 't', header: 'Tür', cell: (l) => <span className="flex items-center gap-2"><Code code={l.attendanceCode} color={l.isPaid ? 'blue' : 'pink'} />{l.typeName}</span> },
              { key: 's', header: 'Başlangıç', sort: (l) => l.startDate, cell: (l) => fmtDate(l.startDate) }, { key: 'e', header: 'Bitiş', sort: (l) => l.endDate, cell: (l) => fmtDate(l.endDate) },
              { key: 'd', header: 'Gün', align: 'right', sort: (l) => l.days, cell: (l) => l.days }, { key: 'o', header: 'Not', cell: (l) => l.note },
              { key: 'x', header: '', align: 'right', cell: (l) => can('leaves:delete', l.companyUuid) && <Confirm size="icon" variant="ghost" aria-label="Sil" danger title="İzin kaydı silinsin mi?" desc="Taslak puantajdaki izin hücreleri önceki koduna döner." confirmLabel="İzni sil" onConfirm={() => del.mutateAsync(l.uuid)}><IconTrash /></Confirm> },
            ]} />
        )}
      </QueryView>
      {edit && <FormDialog<LeaveInput> open onClose={() => setEdit(null)} title={edit === 'new' ? 'Yeni izin' : 'İzni düzenle'} submitLabel="İzni kaydet" schema={leaveSchema}
        defaultValues={edit === 'new' ? { employeeUuid: '', leaveTypeUuid: '', startDate: today(), endDate: today(), note: '' } : { employeeUuid: edit.employeeUuid, leaveTypeUuid: edit.leaveTypeUuid, startDate: edit.startDate, endDate: edit.endDate, note: edit.note }}
        fields={(v) => {
          const co = people.find((e) => e.uuid === v.employeeUuid)?.companyUuid
          return [
            { name: 'employeeUuid', label: 'Çalışan', type: 'select', wide: true, placeholder: 'Seçin', options: edit !== 'new' && !employees.some((e) => e.value === edit.employeeUuid) ? [...employees, { value: edit.employeeUuid, label: edit.employeeName }] : employees },
            { name: 'leaveTypeUuid', label: 'İzin türü', type: 'select', wide: true, placeholder: 'Seçin', options: types.filter((t) => !t.companyUuid || t.companyUuid === co).map((t) => ({ value: t.uuid, label: `${t.name} (${t.attendanceCode})` })) },
            { name: 'startDate', label: 'Başlangıç', type: 'date' },
            { name: 'endDate', label: 'Bitiş', type: 'date', hint: v.startDate && v.endDate >= v.startDate ? `${leaveWorkDays(v.startDate, v.endDate)} izin günü (Pazar ve resmi tatiller hariç)` : undefined },
            { name: 'note', label: 'Not', type: 'textarea' },
          ]
        }} onSubmit={(v) => save.mutateAsync(v)} />}
    </Page>
  )
}

export function LeaveBalancesPage() {
  const scope = useCompanyScope()
  const now = Number(today().slice(0, 4))
  const [year, setYear] = useState(now)
  const query = useQuery(balancesQuery({ companyUuid: scope, year }))
  const can = useCan()
  const set = useMutation({ mutationFn: api.leaves.setCarried, onSuccess: () => toast.success('Devreden izin güncellendi') })
  return (
    <Page title="İzin Bakiyeleri" desc="Hakediş İş Kanunu md.53’e göre otomatik hesaplanır. Yalnızca devreden gün elle girilir.">
      <QueryView query={query}>
        {(rows) => (
          <DataTable rows={rows} rowKey={(r) => `${r.employeeUuid}-${year}`} search={(r) => `${r.fullName} ${r.companyName}`} rowClass={(r) => (r.remaining < 0 ? 'bg-danger-soft/50' : '')}
            toolbar={<><Select aria-label="Yıl" className="w-auto" value={String(year)} onChange={(e) => setYear(Number(e.target.value))} options={[now + 1, now, now - 1, now - 2].filter((y) => y <= now).map((y) => ({ value: String(y), label: String(y) }))} /><span className="ml-auto text-ink-2">Eksi bakiye: {rows.filter((r) => r.remaining < 0).length}</span></>}
            cols={[
              { key: 'n', header: 'Çalışan', sort: (r) => r.fullName, cell: (r) => <PLink to={`employees/${r.employeeUuid}`}>{r.fullName}</PLink> }, { key: 'c', header: 'Şirket', cell: (r) => r.companyName },
              { key: 's', header: 'Hizmet yılı', align: 'right', sort: (r) => r.serviceYears, cell: (r) => r.serviceYears }, { key: 'e', header: 'Hakediş', align: 'right', sort: (r) => r.entitled, cell: (r) => r.entitled },
              { key: 'd', header: 'Devreden', align: 'right', cell: (r) => can('leaves:update', r.companyUuid) ? <CarriedInput key={r.carried} value={r.carried} label={`${r.fullName} devreden gün`} onSave={(v) => set.mutate({ employeeUuid: r.employeeUuid, year, carriedDays: v })} /> : r.carried },
              { key: 'u', header: 'Kullanılan', align: 'right', sort: (r) => r.used, cell: (r) => r.used },
              { key: 'r', header: 'Kalan', align: 'right', sort: (r) => r.remaining, cell: (r) => <span className={cn('font-semibold', r.remaining < 0 && 'text-danger')}>{fmtNum(r.remaining)}</span> },
            ]} />
        )}
      </QueryView>
    </Page>
  )
}
function CarriedInput({ value, onSave, label }: { value: number; onSave: (v: number) => void; label: string }) {
  const [v, setV] = useState<number | null>(value)
  return <NumberInput aria-label={label} className="ml-auto h-8 w-20 text-right" value={v} onChange={setV} onBlur={() => (v ?? 0) !== value && onSave(v ?? 0)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
}

type CreditForm = Pick<CreditLeaveEntry, 'employeeUuid' | 'date' | 'type' | 'note' | 'formNote'> & { hours: number | null }
const creditSchema = z.object({ employeeUuid: z.string().min(1, 'Çalışan seçin'), date: z.string().min(1, 'Tarih girin'), type: z.string(), hours: z.number('Saat girin'), note: z.string(), formNote: z.string() })
  .refine((v) => v.hours !== 0 && (v.type === 'ADJUSTMENT' || v.hours > 0), { path: ['hours'], message: 'Sıfırdan büyük olmalı (yalnızca düzeltme eksi olabilir)' })
export function CreditLeavesPage() {
  const scope = useCompanyScope()
  const p = { companyUuid: scope }
  const list = useQuery(creditLeavesQuery(p))
  const bal = useQuery(creditBalancesQuery(p))
  const st = useQuery(creditStatsQuery(p)).data
  const employees = useEmployeeOptions(scope)
  const can = useCan()
  const [edit, setEdit] = useState<CreditRow | 'new' | null>(null)
  const save = useMutation({ mutationFn: (v: CreditForm) => api.creditLeaves.save(edit === 'new' ? null : (edit as CreditRow).uuid, { ...v, hours: v.hours ?? 0 }), onSuccess: () => toast.success('Hareket kaydedildi') })
  const del = useMutation({ mutationFn: (u: string) => api.creditLeaves.remove(u) })
  const hours = (n: number) => <span className={cn('font-medium', n < 0 && 'text-danger')}>{n > 0 ? '+' : ''}{fmtNum(n)} sa</span>
  return (
    <Page title="Alacak İzin" desc="Fazla çalışmadan doğan saat bazlı izin hareketleri." actions={can('credit-leaves:create') && <Button onClick={() => setEdit('new')}><IconPlus />Yeni hareket</Button>}>
      <Stats>
        <Stat label="Toplam bakiye" value={st ? `${fmtNum(st.total)} sa` : '—'} /><Stat label="Alacağı olan çalışan" value={st?.withCredit ?? '—'} />
        <Stat label="Bu ay kazanılan" value={st ? `${fmtNum(st.earnedThisMonth)} sa` : '—'} /><Stat label="Eksi bakiye" value={st?.negative ?? '—'} tone={st?.negative ? 'danger' : undefined} />
      </Stats>
      <Tabs items={[
        { key: 'b', label: 'Bakiyeler', content: <QueryView query={bal}>{(rows) => <DataTable rows={rows} rowKey={(r) => r.employeeUuid} search={(r) => r.fullName} empty="Alacak izin hareketi yok" cols={[
          { key: 'n', header: 'Çalışan', sort: (r) => r.fullName, cell: (r) => <PLink to={`employees/${r.employeeUuid}`}>{r.fullName}</PLink> }, { key: 'c', header: 'Şirket', cell: (r) => r.companyName },
          { key: 'e', header: 'Kazanılan', align: 'right', cell: (r) => fmtNum(r.earned) }, { key: 'a', header: 'Düzeltme', align: 'right', cell: (r) => fmtNum(r.adjustment) }, { key: 'u', header: 'Kullanılan', align: 'right', cell: (r) => fmtNum(r.used) },
          { key: 'b', header: 'Bakiye', align: 'right', sort: (r) => r.balance, cell: (r) => hours(r.balance) },
        ]} />}</QueryView> },
        { key: 'h', label: 'Hareketler', content: <QueryView query={list}>{(rows) => <DataTable rows={rows} rowKey={(r) => r.uuid} search={(r) => `${r.employeeName} ${r.note}`} onRow={can('credit-leaves:update') ? setEdit : undefined} empty="Hareket yok" cols={[
          { key: 'd', header: 'Tarih', sort: (r) => r.date, cell: (r) => fmtDate(r.date) }, { key: 'n', header: 'Çalışan', sort: (r) => r.employeeName, cell: (r) => r.employeeName }, { key: 'c', header: 'Şirket', cell: (r) => r.companyName },
          { key: 't', header: 'Tür', cell: (r) => CREDIT_TYPE[r.type] }, { key: 'h', header: 'Saat', align: 'right', sort: (r) => r.signedHours, cell: (r) => hours(r.signedHours) }, { key: 'o', header: 'Not', cell: (r) => <>{r.note}{r.formNote && <span className="block text-xs text-ink-3">Form: {r.formNote}</span>}</> },
          { key: 'x', header: '', align: 'right', cell: (r) => can('credit-leaves:delete') && <Confirm size="icon" variant="ghost" aria-label="Sil" danger title="Hareket silinsin mi?" confirmLabel="Hareketi sil" onConfirm={() => del.mutateAsync(r.uuid)}><IconTrash /></Confirm> },
        ]} />}</QueryView> },
      ]} />
      {edit && <FormDialog<CreditForm> open onClose={() => setEdit(null)} title={edit === 'new' ? 'Yeni alacak izin hareketi' : 'Hareketi düzenle'} submitLabel="Kaydet" schema={creditSchema}
        defaultValues={edit === 'new' ? { employeeUuid: '', date: today(), type: 'OVERTIME_EARNED', hours: null, note: '', formNote: '' } : edit}
        fields={[
          { name: 'employeeUuid', label: 'Çalışan', type: 'select', wide: true, placeholder: 'Seçin', options: edit !== 'new' && !employees.some((e) => e.value === edit.employeeUuid) ? [...employees, { value: edit.employeeUuid, label: edit.employeeName }] : employees },
          { name: 'type', label: 'Hareket türü', type: 'select', options: opts(CREDIT_TYPE) }, { name: 'hours', label: 'Saat', type: 'number' }, { name: 'date', label: 'Tarih', type: 'date' },
          { name: 'formNote', label: 'İmzalı form notu' }, { name: 'note', label: 'Not', type: 'textarea' },
        ]} onSubmit={(v) => save.mutateAsync(v)} />}
    </Page>
  )
}

type TypeForm = Pick<LeaveType, 'name' | 'isPaid' | 'countsAgainstBalance' | 'attendanceCode'> & { companyUuid: string }
const typeSchema = z.object({ name: z.string().trim().min(2, 'Ad girin'), isPaid: z.boolean(), countsAgainstBalance: z.boolean(), attendanceCode: z.string().min(1, 'Puantaj kodu seçin'), companyUuid: z.string() })
export function LeaveTypesPage() {
  const query = useQuery(leaveTypesQuery({ companyUuid: useCompanyScope() }))
  const codes = useQuery(codesQuery()).data ?? []
  const companies = useCompanyOptions()
  const can = useCan()
  const [edit, setEdit] = useState<LeaveType | 'new' | null>(null)
  const save = useMutation({ mutationFn: (v: TypeForm) => api.leaves.saveType(edit === 'new' ? null : (edit as LeaveType).uuid, { ...v, companyUuid: v.companyUuid || null }), onSuccess: () => toast.success('İzin türü kaydedildi') })
  const del = useMutation({ mutationFn: (u: string) => api.leaves.removeType(u) })
  const color = (c: string) => codes.find((x) => x.code === c)?.color
  return (
    <Page title="İzin Türleri" actions={can('leaves:manage-types') && <Button onClick={() => setEdit('new')}><IconPlus />Yeni izin türü</Button>}>
      <QueryView query={query}>{(rows) => <DataTable rows={rows} rowKey={(r) => r.uuid} onRow={can('leaves:manage-types') ? setEdit : undefined} cols={[
        { key: 'n', header: 'Ad', cell: (r) => <span className="font-medium">{r.name}</span> }, { key: 'k', header: 'Puantaj kodu', cell: (r) => <Code code={r.attendanceCode} color={color(r.attendanceCode)} /> },
        { key: 'p', header: 'Ücret', cell: (r) => r.isPaid ? <Badge tone="ok">Ücretli</Badge> : <Badge tone="warn">Ücretsiz</Badge> }, { key: 'b', header: 'Yıllık izinden düşer', cell: (r) => r.countsAgainstBalance ? 'Evet' : 'Hayır' },
        { key: 's', header: 'Kapsam', cell: (r) => r.companyName }, { key: 'u', header: 'Kayıt', align: 'right', cell: (r) => r.usage },
        { key: 'x', header: '', align: 'right', cell: (r) => can('leaves:manage-types') && !r.usage && <Confirm size="icon" variant="ghost" aria-label="Sil" danger title={`${r.name} silinsin mi?`} confirmLabel="Türü sil" onConfirm={() => del.mutateAsync(r.uuid)}><IconTrash /></Confirm> },
      ]} />}</QueryView>
      {edit && <FormDialog<TypeForm> open onClose={() => setEdit(null)} title={edit === 'new' ? 'Yeni izin türü' : 'İzin türünü düzenle'} submitLabel="Kaydet" schema={typeSchema}
        defaultValues={edit === 'new' ? { name: '', isPaid: true, countsAgainstBalance: false, attendanceCode: '', companyUuid: '' } : { ...edit, companyUuid: edit.companyUuid ?? '' }}
        fields={[
          { name: 'name', label: 'Ad' }, { name: 'attendanceCode', label: 'Puantaj kodu', type: 'select', placeholder: 'Seçin', options: [...new Map(codes.filter((c) => ['PAID_LEAVE', 'UNPAID_LEAVE', 'REPORTED'].includes(c.effect)).map((c) => [c.code, { value: c.code, label: `${c.code} — ${c.label}` }])).values()] },
          { name: 'companyUuid', label: 'Kapsam', type: 'select', placeholder: 'Tüm şirketler', options: companies, wide: true }, { name: 'isPaid', label: 'Ücretli', type: 'switch' }, { name: 'countsAgainstBalance', label: 'Yıllık izin bakiyesinden düşer', type: 'switch' },
        ]} onSubmit={(v) => save.mutateAsync(v)} />}
    </Page>
  )
}
