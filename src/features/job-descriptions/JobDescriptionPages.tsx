import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { z } from 'zod'
import { DataTable } from '@/components/ui/data-table'
import { Button, Card, Confirm, Facts, Page, QueryView } from '@/components/ui/primitives'
import { SchemaForm } from '@/components/ui/schema-form'
import { useCompanyOptions } from '@/features/companies/queries'
import { api, PLink, useCan, useCompanyScope, usePNav } from '@/lib/app'
import { jobDescriptionQuery, jobDescriptionsQuery } from './queries'

export function JobDescriptionsPage() {
  const query = useQuery(jobDescriptionsQuery({ companyUuid: useCompanyScope() }))
  const nav = usePNav()
  const can = useCan()
  return (
    <Page title="Görev Tanımları" actions={can('job-descriptions:create') && <Button onClick={() => nav('job-descriptions/create')}><IconPlus />Yeni görev tanımı</Button>}>
      <QueryView query={query}>{(rows) => <DataTable rows={rows} rowKey={(r) => r.uuid} search={(r) => `${r.title} ${r.department}`} onRow={(r) => nav(`job-descriptions/${r.uuid}`)} cols={[
        { key: 't', header: 'Başlık', sort: (r) => r.title, cell: (r) => <span className="font-medium">{r.title}</span> }, { key: 'd', header: 'Bölüm', sort: (r) => r.department, cell: (r) => r.department }, { key: 's', header: 'Kapsam', cell: (r) => r.companyName },
        { key: 'w', header: 'Çalışma saatleri', cell: (r) => r.workingHours }, { key: 'e', header: 'Çalışan', align: 'right', sort: (r) => r.employeeCount, cell: (r) => r.employeeCount },
      ]} />}</QueryView>
    </Page>
  )
}

export function JobDescriptionDetailPage({ uuid }: { uuid: string }) {
  const query = useQuery(jobDescriptionQuery(uuid))
  const nav = usePNav()
  const can = useCan()
  const del = useMutation({ mutationFn: () => api.jobDescriptions.remove(uuid), onSuccess: () => { toast.success('Görev tanımı silindi'); nav('job-descriptions') } })
  const list = (l: string[]) => l.length ? <ul className="list-disc pl-5">{l.map((x) => <li key={x}>{x}</li>)}</ul> : '—'
  return (
    <QueryView query={query}>{(j) => (
      <Page title={j.title} desc={j.summary} actions={<>
        {can('job-descriptions:delete') && <Confirm variant="danger" danger title={`${j.title} silinsin mi?`} desc="Bu göreve bağlı çalışanların görev tanımı boşaltılır." confirmLabel="Görev tanımını sil" onConfirm={() => del.mutateAsync()}><IconTrash />Sil</Confirm>}
        {can('job-descriptions:update') && <Button onClick={() => nav(`job-descriptions/${uuid}/edit`)}><IconEdit />Düzenle</Button>}
      </>}>
        <Card><Facts items={[['Bölüm', j.department], ['Kapsam', j.companyName], ['Çalışma saatleri', j.workingHours]]} /></Card>
        <div className="grid gap-4 md:grid-cols-2"><Card title="Sorumluluklar">{list(j.responsibilities)}</Card><Card title="Gereksinimler">{list(j.requirements)}</Card></div>
        <Card title={`Bu görevdeki çalışanlar (${j.employees.length})`}>
          {j.employees.length ? <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">{j.employees.map((e) => <li key={e.uuid}><PLink to={`employees/${e.uuid}`}>{e.fullName}</PLink><span className="block text-xs text-ink-3">{e.companyName}</span></li>)}</ul> : 'Bu görevde çalışan yok.'}
        </Card>
      </Page>
    )}</QueryView>
  )
}

type F = { title: string; department: string; summary: string; workingHours: string; responsibilities: string[]; requirements: string[]; companyUuid: string }
const lines = z.array(z.string()).transform((l) => l.map((x) => x.trim()).filter(Boolean))
const schema = z.object({ title: z.string().trim().min(2, 'Başlık girin'), department: z.string(), summary: z.string(), workingHours: z.string(), responsibilities: lines, requirements: lines, companyUuid: z.string() })
export function JobDescriptionFormPage({ uuid }: { uuid?: string }) {
  const nav = usePNav()
  const companies = useCompanyOptions()
  const query = useQuery({ ...jobDescriptionQuery(uuid ?? ''), enabled: !!uuid })
  const save = useMutation({ mutationFn: (v: F) => api.jobDescriptions.save(uuid ?? null, { ...v, companyUuid: v.companyUuid || null }) })
  const form = (d: F) => (
    <Card><SchemaForm<F> schema={schema} defaultValues={d} submitLabel="Görev tanımını kaydet" onCancel={() => nav(uuid ? `job-descriptions/${uuid}` : 'job-descriptions')}
      fields={[
        { name: 'title', label: 'Başlık' }, { name: 'department', label: 'Bölüm' }, { name: 'companyUuid', label: 'Kapsam', type: 'select', placeholder: 'Tüm şirketler', options: companies }, { name: 'workingHours', label: 'Çalışma saatleri' },
        { name: 'summary', label: 'Özet', type: 'textarea' }, { name: 'responsibilities', label: 'Sorumluluklar', type: 'lines' }, { name: 'requirements', label: 'Gereksinimler', type: 'lines' },
      ]}
      onSubmit={async (v) => { const id = await save.mutateAsync(v); toast.success('Görev tanımı kaydedildi'); await nav(`job-descriptions/${id}`) }} /></Card>
  )
  return (
    <Page title={uuid ? 'Görev tanımını düzenle' : 'Yeni görev tanımı'}>
      {!uuid ? form({ title: '', department: '', summary: '', workingHours: '', responsibilities: [], requirements: [], companyUuid: '' }) : <QueryView query={query}>{(j) => companies.length ? form({ title: j.title, department: j.department, summary: j.summary, workingHours: j.workingHours, responsibilities: j.responsibilities, requirements: j.requirements, companyUuid: j.companyUuid ?? '' }) : null}</QueryView>}
    </Page>
  )
}
