import { IconEdit, IconPlus, IconRefresh, IconTrash } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Card, Confirm, Dialog, Facts, Input, Notice, Page, QueryView } from '@/components/ui/primitives'
import { type FieldDef, FormDialog, SchemaForm } from '@/components/ui/schema-form'
import { api, useCan, usePanel, usePNav } from '@/lib/app'
import { cleanIban, formatIban, isValidIban } from '@/lib/iban'
import { BANK, opts, PURPOSE } from '@/lib/labels'
import type { Company, CompanyBankAccount } from '@/server/types'
import { advisorAccountsQuery, companiesQuery, companyQuery } from './queries'

export function CompaniesPage() {
  const query = useQuery(companiesQuery)
  const nav = usePNav()
  const can = useCan()
  const manager = usePanel() === 'hr-manager'
  return (
    <Page title={manager ? 'Şirket Profilleri' : 'Şirketler'} actions={manager && can('company-profiles:create') && <Button onClick={() => nav('companies/create')}><IconPlus />Yeni şirket</Button>}>
      <QueryView query={query}>{(rows) => <DataTable rows={rows} rowKey={(r) => r.uuid} search={(r) => `${r.name} ${r.legalName}`} onRow={(r) => nav(`companies/${r.uuid}`)} cols={[
        { key: 'n', header: 'Şirket', sort: (r) => r.name, cell: (r) => <><span className="font-medium">{r.name}</span><span className="block text-xs text-ink-3">{r.legalName}</span></> },
        { key: 'e', header: 'Çalışan', align: 'right', sort: (r) => r.employeeCount, cell: (r) => r.employeeCount }, { key: 's', header: 'Maaş günü', align: 'right', cell: (r) => r.salaryDay }, { key: 'a', header: 'Avans günü', align: 'right', cell: (r) => r.advanceDay || 'Yok' },
        { key: 'm', header: 'Mali müşavir', cell: (r) => r.advisorName || '—' }, { key: 'b', header: 'Banka hesabı', align: 'right', cell: (r) => r.accountCount || <Badge tone="warn">Yok</Badge> },
      ]} />}</QueryView>
    </Page>
  )
}

type F = Pick<Company, 'name' | 'legalName' | 'brand' | 'taxOffice' | 'taxNumber' | 'sgkNumber' | 'ownerName' | 'address' | 'advisorName' | 'advisorFirm' | 'advisorEmail' | 'advisorPhone' | 'advisorCc' | 'autoEmailAdvisor'> & { salaryDay: number | null; advanceDay: number | null; logo: string }
const str = z.string().trim()
const email = z.union([z.literal(''), z.email('Geçerli bir e-posta girin')])
const schema = z.object({
  name: str.min(2, 'Kısa ad girin'), legalName: str, brand: str, taxOffice: str, taxNumber: str.regex(/^\d{0,11}$/, 'En fazla 11 rakam'), sgkNumber: str, ownerName: str, address: str, logo: z.string(),
  salaryDay: z.number('1–31').int().min(1, '1–31').max(31, '1–31'), advanceDay: z.number('0–31').int().min(0, '0–31').max(31, '0–31'),
  advisorName: str, advisorFirm: str, advisorEmail: email, advisorPhone: str, autoEmailAdvisor: z.boolean(),
  advisorCc: str.refine((v) => v.split(',').every((x) => !x.trim() || z.email().safeParse(x.trim()).success), 'Virgülle ayrılmış geçerli e-postalar girin'),
})
const BLANK: F = { name: '', legalName: '', brand: '', taxOffice: '', taxNumber: '', sgkNumber: '', ownerName: '', address: '', logo: '', salaryDay: 5, advanceDay: 0, advisorName: '', advisorFirm: '', advisorEmail: '', advisorPhone: '', advisorCc: '', autoEmailAdvisor: true }
const sec = (section: string, l: Array<Omit<FieldDef<F>, 'section'>>) => l.map((f) => ({ ...f, section }))
const FIELDS: FieldDef<F>[] = [
  ...sec('Şirket bilgileri', [
    { name: 'name', label: 'Kısa ad' }, { name: 'legalName', label: 'Ticari unvan' }, { name: 'brand', label: 'Marka' }, { name: 'ownerName', label: 'Şirket sahibi' }, { name: 'taxOffice', label: 'Vergi dairesi' }, { name: 'taxNumber', label: 'Vergi no' },
    { name: 'sgkNumber', label: 'SGK sicil no' }, { name: 'logo', label: 'Logo', type: 'image' }, { name: 'address', label: 'Adres', type: 'textarea' },
  ]),
  ...sec('Ödeme takvimi', [{ name: 'salaryDay', label: 'Maaş günü', type: 'number', hint: 'Ertesi ayın günü (1–31)' }, { name: 'advanceDay', label: 'Avans günü', type: 'number', hint: '0 = avans yok' }]),
  ...sec('Mali müşavir', [
    { name: 'advisorName', label: 'Ad soyad' }, { name: 'advisorFirm', label: 'Büro' }, { name: 'advisorEmail', label: 'E-posta', type: 'email' }, { name: 'advisorPhone', label: 'Telefon' },
    { name: 'advisorCc', label: 'CC e-postaları', hint: 'Virgülle ayırın' }, { name: 'autoEmailAdvisor', label: 'Puantaj gönderiminde otomatik e-posta', type: 'switch' },
  ]),
]
export function CompanyFormPage({ uuid }: { uuid?: string }) {
  const nav = usePNav()
  const query = useQuery({ ...companyQuery(uuid ?? ''), enabled: !!uuid })
  const save = useMutation({ mutationFn: (v: F) => {
    const i = { ...v, salaryDay: v.salaryDay ?? 5, advanceDay: v.advanceDay ?? 0 }
    return uuid ? api.companyProfiles.update(uuid, i) : api.companyProfiles.create(i)
  } })
  const form = (d: F) => <SchemaForm<F> sections schema={schema} defaultValues={d} fields={FIELDS} submitLabel="Şirketi kaydet" onCancel={() => nav(uuid ? `companies/${uuid}` : 'companies')} onSubmit={async (v) => { const id = await save.mutateAsync(v); toast.success('Şirket kaydedildi'); await nav(`companies/${id}`) }} />
  return (
    <Page title={uuid ? 'Şirketi düzenle' : 'Yeni şirket'}>
      {!uuid ? form(BLANK) : <QueryView query={query}>{(c) => form(Object.fromEntries((Object.keys(BLANK) as Array<keyof F>).map((k) => [k, c[k] ?? ''])) as unknown as F)}</QueryView>}
    </Page>
  )
}

export function CompanyDetailPage({ uuid }: { uuid: string }) {
  const query = useQuery(companyQuery(uuid))
  const nav = usePNav()
  const can = useCan()
  const manager = usePanel() === 'hr-manager'
  const del = useMutation({ mutationFn: () => api.companyProfiles.remove(uuid), onSuccess: () => { toast.success('Şirket silindi'); nav('companies') } })
  return (
    <QueryView query={query}>{(c) => (
      <Page title={<span className="flex items-center gap-3">{c.logo && <img src={c.logo} alt="" className="size-9 rounded border object-contain" />}{c.name}</span>} desc={c.legalName}
        actions={manager && <>
          {can('company-profiles:delete', uuid) && <Confirm variant="danger" danger title={`${c.name} silinsin mi?`} desc="Yalnızca çalışanı olmayan şirket silinebilir." confirmLabel="Şirketi sil" onConfirm={() => del.mutateAsync()}><IconTrash />Sil</Confirm>}
          {can('company-profiles:update', uuid) && <Button onClick={() => nav(`companies/${uuid}/edit`)}><IconEdit />Düzenle</Button>}
        </>}>
        <Card title="Şirket bilgileri"><Facts items={[['Marka', c.brand], ['Şirket sahibi', c.ownerName], ['Vergi dairesi', c.taxOffice], ['Vergi no', c.taxNumber], ['SGK sicil no', c.sgkNumber], ['Adres', c.address]]} /></Card>
        <Card title="Ödeme takvimi"><Facts items={[['Maaş günü', `Her ayın ${c.salaryDay}. günü`], ['Avans günü', c.advanceDay ? `Her ayın ${c.advanceDay}. günü` : 'Avans yok']]} /></Card>
        <Accounts companyUuid={uuid} list={c.accounts} canEdit={manager && can('company-profiles:update', uuid)} />
        <Card title="Mali müşavir"><Facts items={[['Ad soyad', c.advisorName], ['Büro', c.advisorFirm], ['E-posta', c.advisorEmail], ['Telefon', c.advisorPhone], ['CC', c.advisorCc], ['Otomatik e-posta', c.autoEmailAdvisor ? 'Açık' : 'Kapalı']]} /></Card>
        {manager && can('advisor-accounts:manage', uuid) && <AdvisorAccounts uuid={uuid} name={c.advisorName} email={c.advisorEmail} />}
      </Page>
    )}</QueryView>
  )
}

type AccForm = Pick<CompanyBankAccount, 'bank' | 'branch' | 'accountName' | 'iban' | 'purposes' | 'isDefault'>
const accSchema = z.object({ bank: z.string(), branch: str, accountName: str.min(2, 'Hesap adı girin'), iban: str.transform(cleanIban).refine(isValidIban, 'Geçerli bir TR IBAN girin'), purposes: z.array(z.string()).min(1, 'En az bir amaç seçin'), isDefault: z.boolean() })
function Accounts({ companyUuid, list, canEdit }: { companyUuid: string; list: CompanyBankAccount[]; canEdit: boolean }) {
  const [edit, setEdit] = useState<CompanyBankAccount | 'new' | null>(null)
  const save = useMutation({ mutationFn: (v: AccForm) => api.companyProfiles.saveAccount(edit === 'new' ? null : (edit as CompanyBankAccount).uuid, { ...v, companyUuid }), onSuccess: () => toast.success('Banka hesabı kaydedildi') })
  const del = useMutation({ mutationFn: (u: string) => api.companyProfiles.removeAccount(u) })
  return (
    <Card pad={false} title="Banka hesapları" actions={canEdit && <Button size="sm" variant="outline" onClick={() => setEdit('new')}><IconPlus />Hesap ekle</Button>}>
      <DataTable rows={list} rowKey={(a) => a.uuid} empty="Banka hesabı yok" onRow={canEdit ? setEdit : undefined} cols={[
        { key: 'b', header: 'Banka', cell: (a) => <>{BANK[a.bank]}<span className="block text-xs text-ink-3">{a.branch}</span></> }, { key: 'n', header: 'Hesap adı', cell: (a) => a.accountName }, { key: 'i', header: 'IBAN', cell: (a) => <span className="whitespace-nowrap tabular-nums">{formatIban(a.iban)}</span> },
        { key: 'p', header: 'Kullanım', cell: (a) => a.purposes.map((p) => PURPOSE[p]).join(', ') }, { key: 'd', header: '', cell: (a) => a.isDefault && <Badge tone="primary">Varsayılan</Badge> },
        { key: 'x', header: '', align: 'right', cell: (a) => canEdit && <Confirm size="icon" variant="ghost" aria-label="Sil" danger title="Banka hesabı silinsin mi?" confirmLabel="Hesabı sil" onConfirm={() => del.mutateAsync(a.uuid)}><IconTrash /></Confirm> },
      ]} />
      {edit && <FormDialog<AccForm> open onClose={() => setEdit(null)} title={edit === 'new' ? 'Banka hesabı ekle' : 'Banka hesabını düzenle'} submitLabel="Hesabı kaydet" schema={accSchema}
        defaultValues={edit === 'new' ? { bank: 'GENERIC', branch: '', accountName: '', iban: '', purposes: ['SALARY'], isDefault: !list.length } : edit}
        fields={[
          { name: 'bank', label: 'Banka şablonu', type: 'select', options: opts(BANK) }, { name: 'branch', label: 'Şube' }, { name: 'accountName', label: 'Hesap adı', wide: true }, { name: 'iban', label: 'IBAN', wide: true },
          { name: 'purposes', label: 'Kullanım amacı', type: 'multi', options: opts(PURPOSE), wide: true }, { name: 'isDefault', label: 'Varsayılan hesap', type: 'switch' },
        ]} onSubmit={(v) => save.mutateAsync(v)} />}
    </Card>
  )
}

const generate = () => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  return [...crypto.getRandomValues(new Uint32Array(14))].map((n) => abc[n % abc.length]).join('')
}
function AdvisorAccounts({ uuid, name, email: mail }: { uuid: string; name: string; email: string }) {
  const query = useQuery(advisorAccountsQuery(uuid))
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const add = useMutation({
    mutationFn: () => api.companyProfiles.addAdvisor(uuid, f),
    onSuccess: (r) => {
      toast.success(r.existing ? 'Mevcut müşavir hesabı şirkete bağlandı; şifresi değişmedi' : 'Müşavir hesabı oluşturuldu. Şifreyi müşavire iletin.', { duration: 8000 })
      if (r.existing) setOpen(false)
    },
  })
  const del = useMutation({ mutationFn: (u: string) => api.companyProfiles.removeAdvisor(uuid, u), onSuccess: () => toast.success('Müşavir bu şirketten çıkarıldı') })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const created = add.isSuccess && !add.data.existing
  return (
    <Card pad={false} title="Mali Müşavir Hesabı" actions={<Button size="sm" variant="outline" onClick={() => { add.reset(); setF({ name, email: mail, password: generate() }); setOpen(true) }}><IconPlus />Hesap ekle</Button>}>
      <QueryView query={query}>{(rows) => <DataTable rows={rows} rowKey={(r) => r.userUuid} empty="Bağlı müşavir hesabı yok" cols={[
        { key: 'n', header: 'Ad', cell: (r) => r.name }, { key: 'e', header: 'E-posta', cell: (r) => r.email }, { key: 'c', header: 'Bağlı şirketler', cell: (r) => r.companies.join(', ') },
        { key: 'x', header: '', align: 'right', cell: (r) => <Confirm size="sm" variant="ghost" title={`${r.name} bu şirketten çıkarılsın mı?`} desc="Hesap silinmez; müşavirin diğer şirketlere erişimi sürer." confirmLabel="Şirketten çıkar" onConfirm={() => del.mutateAsync(r.userUuid)}>Çıkar</Confirm> },
      ]} />}</QueryView>
      <Dialog open={open} onOpenChange={setOpen} title="Mali müşavir hesabı ekle" desc="E-posta zaten bir müşavir hesabına aitse şifre değişmez, hesap yalnızca bu şirkete eklenir.">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Ad soyad<Input value={f.name} onChange={set('name')} disabled={created} /></label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">E-posta<Input type="email" value={f.email} onChange={set('email')} disabled={created} /></label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Şifre<span className="flex gap-2"><Input value={f.password} onChange={set('password')} readOnly={created} className="font-mono" /><Button variant="outline" size="icon" className="size-9" aria-label="Yeni şifre üret" disabled={created} onClick={() => setF({ ...f, password: generate() })}><IconRefresh /></Button></span></label>
          {created && <Notice tone="ok">Hesap hazır. Bu şifre yalnızca şimdi görüntülenir; kopyalayıp güvenli bir yoldan iletin.</Notice>}
          <div className="flex justify-end gap-2">
            {created ? <Button onClick={() => setOpen(false)}>Kapat</Button> : <Button disabled={!f.name || !/^\S+@\S+\.\S+$/.test(f.email) || add.isPending} onClick={() => add.mutate()}>Hesabı ekle</Button>}
          </div>
        </div>
      </Dialog>
    </Card>
  )
}
