import { IconPlus, IconTrash } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Code, Confirm, Page, QueryView } from '@/components/ui/primitives'
import { FormDialog } from '@/components/ui/schema-form'
import { useCompanyOptions } from '@/features/companies/queries'
import { api, useCan, useCompanyScope } from '@/lib/app'
import { COLOR, EFFECT, opts } from '@/lib/labels'
import { fmtNum } from '@/lib/utils'
import type { AttendanceCode } from '@/server/types'
import { codesQuery } from './queries'

type F = Pick<AttendanceCode, 'code' | 'label' | 'effect' | 'countsAsWorkedDay' | 'affectsPayroll' | 'tracksHours' | 'color' | 'isActive'> & { multiplier: number | null; companyUuid: string }
const schema = z.object({
  code: z.string().trim().min(1, 'Kod girin').max(10, 'En fazla 10 karakter'), label: z.string().trim().min(2, 'Ad girin'), effect: z.string(), countsAsWorkedDay: z.boolean(), affectsPayroll: z.boolean(),
  multiplier: z.number('Çarpan girin').min(0, 'Eksi olamaz'), tracksHours: z.boolean(), color: z.string(), isActive: z.boolean(), companyUuid: z.string(),
})
export function AttendanceCodesPage() {
  const query = useQuery(codesQuery({ companyUuid: useCompanyScope() }))
  const companies = useCompanyOptions()
  const can = useCan()
  const [edit, setEdit] = useState<AttendanceCode | 'new' | null>(null)
  const save = useMutation({ mutationFn: (v: F) => api.attendanceCodes.save(edit === 'new' ? null : (edit as AttendanceCode).uuid, { ...v, companyUuid: v.companyUuid || null, multiplier: v.multiplier ?? 1 }), onSuccess: () => toast.success('Devam kodu kaydedildi') })
  const del = useMutation({ mutationFn: (u: string) => api.attendanceCodes.remove(u) })
  const system = edit !== null && edit !== 'new' && edit.isSystem
  return (
    <Page title="Devam Kodları" desc="Şirkete özel kod, aynı koddaki genel tanımı o şirkette ezer. Maaş kesintisi ve ekleri standart formüldeki sistem kodlarına göre hesaplanır." actions={can('attendance-codes:create') && <Button onClick={() => setEdit('new')}><IconPlus />Yeni kod</Button>}>
      <QueryView query={query}>{(rows) => <DataTable rows={rows} rowKey={(r) => r.uuid} search={(r) => `${r.code} ${r.label}`} pageSize={50} onRow={can('attendance-codes:update') ? setEdit : undefined} cols={[
        { key: 'k', header: 'Kod', sort: (r) => r.code, cell: (r) => <Code code={r.code} color={r.color} /> }, { key: 'l', header: 'Ad', sort: (r) => r.label, cell: (r) => r.label }, { key: 'e', header: 'Etki', sort: (r) => EFFECT[r.effect], cell: (r) => <>{EFFECT[r.effect]}{r.multiplier !== 1 && ` (×${fmtNum(r.multiplier)})`}</> },
        { key: 'w', header: 'Çalışılan güne sayılır', align: 'center', cell: (r) => r.countsAsWorkedDay ? '✓' : '—' }, { key: 'h', header: 'Saat takibi', align: 'center', cell: (r) => r.tracksHours ? '✓' : '—' },
        { key: 's', header: 'Kapsam', cell: (r) => r.companyName }, { key: 'a', header: 'Durum', cell: (r) => <span className="flex gap-1">{r.isActive ? <Badge tone="ok">Aktif</Badge> : <Badge>Pasif</Badge>}{r.isSystem && <Badge tone="info">Sistem</Badge>}</span> },
        { key: 'x', header: '', align: 'right', cell: (r) => !r.isSystem && can('attendance-codes:delete') && <Confirm size="icon" variant="ghost" aria-label="Sil" danger title={`${r.code} kodu silinsin mi?`} confirmLabel="Kodu sil" onConfirm={() => del.mutateAsync(r.uuid)}><IconTrash /></Confirm> },
      ]} />}</QueryView>
      {edit && <FormDialog<F> open onClose={() => setEdit(null)} title={edit === 'new' ? 'Yeni devam kodu' : `${edit.code} kodunu düzenle`} submitLabel="Kaydet" schema={schema}
        defaultValues={edit === 'new' ? { code: '', label: '', effect: 'WORKED', countsAsWorkedDay: true, affectsPayroll: false, multiplier: 1, tracksHours: false, color: 'teal', isActive: true, companyUuid: '' } : { ...edit, companyUuid: edit.companyUuid ?? '' }}
        fields={[
          { name: 'code', label: 'Kod', disabled: system }, { name: 'label', label: 'Ad' }, { name: 'effect', label: 'Etki', type: 'select', options: opts(EFFECT), disabled: system }, { name: 'multiplier', label: 'Çarpan', type: 'number' },
          { name: 'color', label: 'Renk', type: 'select', options: opts(COLOR) }, { name: 'companyUuid', label: 'Kapsam', type: 'select', placeholder: 'Tüm şirketler', options: companies, disabled: system },
          { name: 'countsAsWorkedDay', label: 'Çalışılan güne sayılır', type: 'switch' }, { name: 'affectsPayroll', label: 'Maaşı etkiler', type: 'switch' }, { name: 'tracksHours', label: 'Saat takibi', type: 'switch' }, { name: 'isActive', label: 'Aktif', type: 'switch' },
        ]} onSubmit={(v) => save.mutateAsync(system ? { ...v, code: edit.code, effect: edit.effect, companyUuid: '' } : v)} />}
    </Page>
  )
}
