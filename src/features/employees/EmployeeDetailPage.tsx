import { IconDownload, IconEdit, IconPlus, IconTrash, IconUpload } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Card, Code, Confirm, Dialog, Facts, Input, Page, QueryView, Select, Stat, Stats, Tabs } from '@/components/ui/primitives'
import { FormDialog } from '@/components/ui/schema-form'
import { balancesQuery, leavesQuery } from '@/features/leaves/queries'
import { api, useCan, usePanel, usePNav } from '@/lib/app'
import { formatIban } from '@/lib/iban'
import { CONTRACT, DOCUMENT, EDUCATION, EMPLOYMENT, GENDER, MARITAL, opts, PAY_PERIOD } from '@/lib/labels'
import { download, fmtDate, fmtMoney } from '@/lib/utils'
import type { EmployeeRow } from '@/server/modules/employees'
import { today } from '@/server/rules/dates'
import type { Compensation, DocumentType } from '@/server/types'
import { compensationsQuery, documentsQuery, employeeQuery } from './queries'

export function EmployeeDetailPage({ uuid }: { uuid: string }) {
  const query = useQuery(employeeQuery(uuid))
  const can = useCan()
  const nav = usePNav()
  const writable = usePanel() !== 'accounting'
  const remove = useMutation({ mutationFn: () => api.employees.remove(uuid), onSuccess: () => { toast.success('Çalışan silindi'); nav('employees') } })
  return (
    <QueryView query={query}>
      {(e) => (
        <Page
          title={<span className="flex flex-wrap items-center gap-2">{e.fullName}{e.status === 'ACTIVE' ? <Badge tone="ok">Aktif</Badge> : <Badge>Ayrıldı</Badge>}</span>}
          desc={`${e.position || 'Unvan yok'} · ${e.companyName} · ${e.serviceYears} yıl hizmet`}
          actions={
            <>
              {writable && can('employees:delete', e.companyUuid) && <Confirm variant="danger" danger title={`${e.fullName} silinsin mi?`} desc="Çalışan listelerden kaldırılır. Geçmiş kilitli puantajlar ve ödemeler etkilenmez. İşten ayrılan çalışan için silmek yerine çıkış tarihi girin." confirmLabel="Çalışanı sil" onConfirm={() => remove.mutateAsync()}><IconTrash />Sil</Confirm>}
              {writable && can('employees:update', e.companyUuid) && <Button onClick={() => nav(`employees/${uuid}/edit`)}><IconEdit />Düzenle</Button>}
            </>
          }>
          <Tabs items={[
            { key: 'ozluk', label: 'Özlük', content: <Personal e={e} writable={writable} /> },
            ...(can('compensations:list', e.companyUuid) ? [{ key: 'maas', label: 'Maaş', content: <Salary e={e} writable={writable} /> }] : []),
            { key: 'izin', label: 'İzin Bakiyesi', content: <Leave uuid={uuid} /> },
          ]} />
        </Page>
      )}
    </QueryView>
  )
}

function Personal({ e, writable }: { e: EmployeeRow; writable: boolean }) {
  const can = useCan()
  return (
    <>
      <Card title="Kimlik & İletişim"><Facts items={[['T.C. kimlik no', e.tckn], ['Doğum tarihi', fmtDate(e.birthDate)], ['Cinsiyet', GENDER[e.gender]], ['Medeni durum', MARITAL[e.maritalStatus]], ['Telefon', e.phone], ['E-posta', e.email], ['Eğitim', e.education && EDUCATION[e.education]], ['Kan grubu', e.bloodType], ['Askerlik', e.militaryService], ['Adres', e.address]]} /></Card>
      <Card title="İstihdam"><Facts items={[['Şirket', e.companyName], ['Bölüm', e.department], ['Görev tanımı', e.jobTitle], ['İşe giriş', fmtDate(e.employmentStartDate)], ['Çalışma şekli', EMPLOYMENT[e.employmentType]], ['Sözleşme', CONTRACT[e.contractType] + (e.contractEndDate ? ` · ${fmtDate(e.contractEndDate)}` : '')], ['Deneme süresi', `${e.probationMonths} ay`], ...(e.exitDate ? [['Çıkış', `${fmtDate(e.exitDate)} · ${e.exitReason}`] as [string, string]] : [])]} /></Card>
      <Card title="Ödeme, puantaj ve kesintiler"><Facts items={[['IBAN', e.iban ? <span className="tabular-nums">{formatIban(e.iban)}</span> : <Badge tone="warn">IBAN eksik</Badge>], ['PDKS kart no', e.pdksCardNo], ['Emekli', e.isRetired ? 'Evet' : 'Hayır'], ['BES kesintisi', e.hasBes ? 'Var' : 'Yok'], ['İcra kesintisi', e.hasEnforcement ? 'Var' : 'Yok'], ['Notlar', e.notes]]} /></Card>
      {can('employee-documents:list', e.companyUuid) && <Documents e={e} writable={writable} />}
    </>
  )
}

function Documents({ e, writable }: { e: EmployeeRow; writable: boolean }) {
  const query = useQuery(documentsQuery(e.uuid))
  const can = useCan()
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<DocumentType>('IDENTITY')
  const [title, setTitle] = useState('')
  const [until, setUntil] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const add = useMutation({ mutationFn: () => api.employeeDocuments.create({ employeeUuid: e.uuid, type, title: title || DOCUMENT[type], retentionUntil: until, file: file! }), onSuccess: () => { toast.success('Evrak yüklendi'); setOpen(false); setFile(null); setTitle(''); setUntil('') } })
  const del = useMutation({ mutationFn: (u: string) => api.employeeDocuments.remove(u) })
  return (
    <Card pad={false} title="Özlük evrakı" actions={writable && can('employee-documents:create', e.companyUuid) && <Button size="sm" variant="outline" onClick={() => setOpen(true)}><IconUpload />Evrak yükle</Button>}>
      <QueryView query={query}>
        {(list) => (
          <DataTable rows={list} rowKey={(d) => d.uuid} empty="Yüklenmiş evrak yok" cols={[
            { key: 't', header: 'Tür', cell: (d) => DOCUMENT[d.type] },
            { key: 'n', header: 'Başlık', cell: (d) => <>{d.title}<span className="block text-xs text-ink-3">{d.fileName} · {Math.ceil(d.fileSize / 1024)} KB</span></> },
            { key: 'r', header: 'Saklama sonu (KVKK)', cell: (d) => d.retentionUntil && d.retentionUntil < today() ? <Badge tone="danger">Süresi doldu · {fmtDate(d.retentionUntil)}</Badge> : fmtDate(d.retentionUntil) },
            { key: 'a', header: '', align: 'right', cell: (d) => (
              <span className="inline-flex gap-1">
                <Button size="icon" variant="ghost" aria-label="İndir" onClick={async () => {
                  try {
                    download(d.fileName, await api.employeeDocuments.content(d.uuid), d.mimeType)
                  } catch (x) { toast.error((x as Error).message) }
                }}><IconDownload /></Button>
                {writable && can('employee-documents:delete', e.companyUuid) && <Confirm size="icon" variant="ghost" aria-label="Sil" danger title="Evrak silinsin mi?" desc="Dosya kalıcı olarak silinir." confirmLabel="Evrakı sil" onConfirm={() => del.mutateAsync(d.uuid)}><IconTrash /></Confirm>}
              </span>
            ) },
          ]} />
        )}
      </QueryView>
      <Dialog open={open} onOpenChange={setOpen} title="Evrak yükle">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Tür<Select value={type} onChange={(x) => setType(x.target.value as DocumentType)} options={opts(DOCUMENT)} /></label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Başlık<Input value={title} onChange={(x) => setTitle(x.target.value)} placeholder={DOCUMENT[type]} /></label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Saklama son tarihi (KVKK)<Input type="date" value={until} onChange={(x) => setUntil(x.target.value)} /></label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Dosya (en fazla 10 MB)<Input type="file" className="pt-1.5" onChange={(x) => setFile(x.target.files?.[0] ?? null)} /></label>
          <Button className="self-end" disabled={!file || add.isPending} onClick={() => add.mutate()}>Yükle</Button>
        </div>
      </Dialog>
    </Card>
  )
}

type CompForm = Pick<Compensation, 'currency' | 'payPeriod' | 'gross' | 'effectiveDate' | 'isActive' | 'comment'> & { amount: number | null }
const compSchema = z.object({ amount: z.number('Tutar girin').positive('Sıfırdan büyük olmalı'), currency: z.string(), payPeriod: z.string(), gross: z.boolean(), effectiveDate: z.string().min(1, 'Tarih girin'), isActive: z.boolean(), comment: z.string() })
function Salary({ e, writable }: { e: EmployeeRow; writable: boolean }) {
  const query = useQuery(compensationsQuery(e.uuid))
  const can = useCan()
  const [edit, setEdit] = useState<Compensation | 'new' | null>(null)
  const save = useMutation({ mutationFn: async (v: CompForm): Promise<unknown> => {
    const i = { ...v, amount: v.amount ?? 0 }
    return edit === 'new' ? api.compensations.create(e.uuid, i) : api.compensations.update((edit as Compensation).uuid, i)
  } })
  const del = useMutation({ mutationFn: (u: string) => api.compensations.remove(u) })
  const canUpdate = writable && can('compensations:update', e.companyUuid)
  return (
    <>
      <Stats><Stat label="Güncel aylık net maaş" value={fmtMoney(e.netSalary)} hint={e.netSalary == null ? 'Aktif aylık net kayıt yok; maaş hesabına 0 girer' : undefined} tone={e.netSalary == null ? 'warn' : undefined} /></Stats>
      <Card pad={false} title="Maaş geçmişi" actions={writable && can('compensations:create', e.companyUuid) && <Button size="sm" onClick={() => setEdit('new')}><IconPlus />Yeni maaş / zam</Button>}>
        <QueryView query={query}>
          {(list) => (
            <DataTable rows={list} rowKey={(c) => c.uuid} empty="Maaş kaydı yok" onRow={canUpdate ? setEdit : undefined} cols={[
              { key: 'd', header: 'Geçerlilik', cell: (c) => fmtDate(c.effectiveDate) },
              { key: 'a', header: 'Tutar', align: 'right', cell: (c) => c.currency === 'TRY' ? fmtMoney(c.amount) : `${c.amount} ${c.currency}` },
              { key: 'p', header: 'Dönem', cell: (c) => `${PAY_PERIOD[c.payPeriod]} · ${c.gross ? 'Brüt' : 'Net'}` },
              { key: 'c', header: 'Not', cell: (c) => c.comment },
              { key: 's', header: 'Durum', cell: (c) => c.isActive ? <Badge tone="ok">Güncel</Badge> : <Badge>Geçmiş</Badge> },
              ...(writable && can('compensations:delete', e.companyUuid) ? [{ key: 'x', header: '', align: 'right' as const, cell: (c: Compensation) => <Confirm size="icon" variant="ghost" aria-label="Sil" danger title="Maaş kaydı silinsin mi?" confirmLabel="Kaydı sil" onConfirm={() => del.mutateAsync(c.uuid)}><IconTrash /></Confirm> }] : []),
            ]} />
          )}
        </QueryView>
      </Card>
      {edit && <FormDialog<CompForm> open onClose={() => setEdit(null)} title={edit === 'new' ? 'Yeni maaş / zam' : 'Maaş kaydını düzenle'} submitLabel="Kaydet" schema={compSchema}
        defaultValues={edit === 'new' ? { amount: null, currency: 'TRY', payPeriod: 'MONTHLY', gross: false, effectiveDate: today(), isActive: true, comment: '' } : edit}
        fields={[
          { name: 'amount', label: 'Tutar', type: 'number' }, { name: 'effectiveDate', label: 'Geçerlilik tarihi', type: 'date' },
          { name: 'currency', label: 'Para birimi', type: 'select', options: ['TRY', 'USD', 'EUR'].map((x) => ({ value: x, label: x })) }, { name: 'payPeriod', label: 'Dönem', type: 'select', options: opts(PAY_PERIOD) },
          { name: 'gross', label: 'Brüt tutar', type: 'switch' }, { name: 'isActive', label: 'Güncel maaş', type: 'switch' }, { name: 'comment', label: 'Not', wide: true },
        ]} onSubmit={(v) => save.mutateAsync(v)} />}
    </>
  )
}

function Leave({ uuid }: { uuid: string }) {
  const year = Number(today().slice(0, 4))
  const bal = useQuery(balancesQuery({ year, employeeUuid: uuid }))
  const recs = useQuery(leavesQuery({ employeeUuid: uuid }))
  return (
    <>
      <QueryView query={bal}>
        {([b]) => b ? (
          <Stats>
            <Stat label={`Kalan (${year})`} value={`${b.remaining} gün`} tone={b.remaining < 0 ? 'danger' : undefined} />
            <Stat label="Hakediş" value={`${b.entitled} gün`} hint={`${b.serviceYears} hizmet yılı`} />
            <Stat label="Devreden" value={`${b.carried} gün`} />
            <Stat label="Kullanılan" value={`${b.used} gün`} />
          </Stats>
        ) : null}
      </QueryView>
      <QueryView query={recs}>
        {(list) => <DataTable rows={list} rowKey={(l) => l.uuid} empty="İzin kaydı yok" cols={[
          { key: 't', header: 'Tür', cell: (l) => <span className="flex items-center gap-2"><Code code={l.attendanceCode} color="blue" />{l.typeName}</span> },
          { key: 's', header: 'Başlangıç', cell: (l) => fmtDate(l.startDate) }, { key: 'e', header: 'Bitiş', cell: (l) => fmtDate(l.endDate) },
          { key: 'd', header: 'Gün', align: 'right', cell: (l) => l.days }, { key: 'n', header: 'Not', cell: (l) => l.note },
        ]} />}
      </QueryView>
    </>
  )
}
