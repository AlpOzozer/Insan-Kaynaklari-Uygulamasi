import { IconBuildingBank, IconCheck, IconDownload, IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Card, Checkbox, Confirm, Facts, Notice, Page, QueryView, Select, Stat, Stats } from '@/components/ui/primitives'
import { SchemaForm } from '@/components/ui/schema-form'
import { companyQuery, useCompanyOptions } from '@/features/companies/queries'
import { useEmployeeOptions } from '@/features/employees/queries'
import { api, PLink, useCan, usePNav } from '@/lib/app'
import { formatIban } from '@/lib/iban'
import { BANK, opts, PAYMENT_STATUS, PAYMENT_STATUS_LABEL, PAYMENT_TYPE } from '@/lib/labels'
import { download, fmtDate, fmtMoney, fmtPeriodKey } from '@/lib/utils'
import { today } from '@/server/rules/dates'
import { normalizeText } from '@/server/rules/pdks'
import type { Payment, PaymentType } from '@/server/types'
import { bankFile } from './bank-file'
import { paymentQuery, paymentsQuery } from './queries'

const sum = (l: Array<{ amount: number }>) => l.reduce((s, x) => s + x.amount, 0)
const periodsOf = (l: Payment[]) => [...new Set(l.map((p) => p.period))].sort().reverse().map((p) => ({ value: p, label: fmtPeriodKey(p) }))
const StatusBadge = ({ s }: { s: Payment['status'] }) => <Badge tone={PAYMENT_STATUS[s].tone}>{PAYMENT_STATUS[s].label}</Badge>

export function PaymentsPage() {
  const query = useQuery(paymentsQuery())
  const nav = usePNav()
  const can = useCan()
  const companies = useCompanyOptions()
  const [period, setPeriod] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [company, setCompany] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const mark = useMutation({ mutationFn: (u: string[]) => api.payments.markPaid(u), onSuccess: (n) => { toast.success(`${n} ödeme "ödendi" işaretlendi`); setSel(new Set()) } })
  return (
    <Page title="Ödemeler" actions={<>
      <Button variant="outline" onClick={() => nav('payments/bank-file')}><IconBuildingBank />Banka talimatı</Button>
      {can('payments:create') && <Button onClick={() => nav('payments/create')}><IconPlus />Yeni ödeme</Button>}
    </>}>
      <QueryView query={query}>{(all) => {
        const rows = all.filter((p) => (!period || p.period === period) && (!status || p.status === status) && (!type || p.type === type) && (!company || p.companyUuid === company))
        const pending = rows.filter((p) => p.status === 'PENDING')
        // Seçim yalnızca görünen bekleyen kayıtlar için geçerlidir
        const chosen = pending.filter((p) => sel.has(p.uuid))
        return <>
          <Stats>
            <Stat label="Toplam" value={fmtMoney(sum(rows.filter((p) => p.status !== 'CANCELLED')))} hint={`${rows.length} kayıt`} /><Stat label="Bekleyen" value={fmtMoney(sum(pending))} hint={`${pending.length} kayıt`} />
            <Stat label="Ödenen" value={fmtMoney(sum(rows.filter((p) => p.status === 'PAID')))} /><Stat label="IBAN’ı eksik bekleyen" value={pending.filter((p) => !p.iban).length} tone={pending.some((p) => !p.iban) ? 'warn' : undefined} />
          </Stats>
          <DataTable rows={rows} rowKey={(p) => p.uuid} search={(p) => `${p.employeeName} ${p.companyName} ${p.note}`} onRow={(p) => nav(`payments/${p.uuid}`)} empty="Ödeme yok"
            toolbar={<>
              <Select aria-label="Dönem" className="w-auto" value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="Tüm dönemler" options={periodsOf(all)} />
              <Select aria-label="Durum" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Tüm durumlar" options={opts(PAYMENT_STATUS_LABEL)} />
              <Select aria-label="Tür" className="w-auto" value={type} onChange={(e) => setType(e.target.value)} placeholder="Tüm türler" options={opts(PAYMENT_TYPE)} />
              {companies.length > 1 && <Select aria-label="Şirket" className="w-auto" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Tüm şirketler" options={companies} />}
              {chosen.length > 0 && <Confirm className="ml-auto" size="sm" title={`${chosen.length} ödeme "ödendi" işaretlensin mi?`} desc={`Toplam ${fmtMoney(sum(chosen))}`} confirmLabel="Ödendi işaretle" onConfirm={() => mark.mutateAsync(chosen.map((p) => p.uuid))}><IconCheck />{chosen.length} kaydı ödendi işaretle</Confirm>}
            </>}
            cols={[
              ...(can('payments:update') ? [{
                key: 'c', header: <Checkbox aria-label="Bekleyenlerin tümünü seç" checked={pending.length > 0 && chosen.length === pending.length} onChange={(e) => setSel(new Set(e.target.checked ? pending.map((p) => p.uuid) : []))} />,
                cell: (p: (typeof rows)[number]) => p.status === 'PENDING' && <Checkbox aria-label={`${p.employeeName} seç`} checked={sel.has(p.uuid)} onClick={(e) => e.stopPropagation()} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(p.uuid); else n.delete(p.uuid); setSel(n) }} />,
              }] : []),
              { key: 'n', header: 'Çalışan', sort: (p) => p.employeeName, cell: (p) => <><span className="font-medium">{p.employeeName}</span>{!p.iban && <Badge tone="warn" className="ml-2">IBAN eksik</Badge>}</> }, { key: 'co', header: 'Şirket', sort: (p) => p.companyName, cell: (p) => p.companyName },
              { key: 't', header: 'Tür', cell: (p) => PAYMENT_TYPE[p.type] }, { key: 'p', header: 'Dönem', sort: (p) => p.period, cell: (p) => fmtPeriodKey(p.period) }, { key: 'd', header: 'Ödeme tarihi', sort: (p) => p.paymentDate, cell: (p) => fmtDate(p.paymentDate) },
              { key: 'a', header: 'Tutar', align: 'right', sort: (p) => p.amount, cell: (p) => fmtMoney(p.amount) }, { key: 's', header: 'Durum', cell: (p) => <StatusBadge s={p.status} /> },
            ]} />
        </>
      }}</QueryView>
    </Page>
  )
}

export function PaymentDetailPage({ uuid }: { uuid: string }) {
  const query = useQuery(paymentQuery(uuid))
  const nav = usePNav()
  const can = useCan()
  const del = useMutation({ mutationFn: () => api.payments.remove(uuid), onSuccess: () => { toast.success('Ödeme silindi'); nav('payments') } })
  const mark = useMutation({ mutationFn: () => api.payments.markPaid([uuid]), onSuccess: () => toast.success('Ödendi işaretlendi') })
  return <QueryView query={query}>{(p) => (
    <Page title={`${PAYMENT_TYPE[p.type]} ödemesi`} desc={`${p.employeeName} · ${p.companyName}`} actions={<>
      {can('payments:delete') && p.status !== 'PAID' && <Confirm variant="danger" danger title="Ödeme silinsin mi?" confirmLabel="Ödemeyi sil" onConfirm={() => del.mutateAsync()}><IconTrash />Sil</Confirm>}
      {can('payments:update') && <Button variant="outline" onClick={() => nav(`payments/${uuid}/edit`)}><IconEdit />Düzenle</Button>}
      {can('payments:update') && p.status === 'PENDING' && <Button disabled={mark.isPending} onClick={() => mark.mutate()}><IconCheck />Ödendi işaretle</Button>}
    </>}>
      <Card><Facts items={[['Tutar', <span className="text-lg font-semibold">{fmtMoney(p.amount)}</span>], ['Durum', <StatusBadge s={p.status} />], ['Çalışan', <PLink to={`employees/${p.employeeUuid}`}>{p.employeeName}</PLink>], ['IBAN', p.iban ? formatIban(p.iban) : <Badge tone="warn">Eksik</Badge>], ['Dönem', fmtPeriodKey(p.period)], ['Ödeme tarihi', fmtDate(p.paymentDate)], ['Banka', p.bankName], ['Not', p.note]]} /></Card>
    </Page>
  )}</QueryView>
}

type F = Pick<Payment, 'employeeUuid' | 'type' | 'period' | 'paymentDate' | 'status' | 'bankName' | 'note'> & { amount: number | null }
const schema = z.object({ employeeUuid: z.string().min(1, 'Çalışan seçin'), type: z.string(), amount: z.number('Tutar girin').positive('Sıfırdan büyük olmalı'), period: z.string().regex(/^\d{4}-\d{2}$/, 'Dönem seçin'), paymentDate: z.string().min(1, 'Tarih girin'), status: z.string(), bankName: z.string(), note: z.string() })
export function PaymentFormPage({ uuid }: { uuid?: string }) {
  const nav = usePNav()
  const employees = useEmployeeOptions(undefined, false)
  const query = useQuery({ ...paymentQuery(uuid ?? ''), enabled: !!uuid })
  const save = useMutation({ mutationFn: (v: F) => {
    const i = { ...v, amount: v.amount ?? 0 }
    return uuid ? api.payments.update(uuid, i) : api.payments.create(i)
  } })
  const form = (d: F) => employees.length > 0 && <Card><SchemaForm<F> schema={schema} defaultValues={d} submitLabel="Ödemeyi kaydet" onCancel={() => nav(uuid ? `payments/${uuid}` : 'payments')}
    fields={[
      { name: 'employeeUuid', label: 'Çalışan', type: 'select', placeholder: 'Seçin', options: employees, wide: true }, { name: 'type', label: 'Tür', type: 'select', options: opts(PAYMENT_TYPE) }, { name: 'amount', label: 'Tutar (₺)', type: 'number' }, { name: 'period', label: 'Dönem', type: 'month' },
      { name: 'paymentDate', label: 'Ödeme tarihi', type: 'date' }, { name: 'status', label: 'Durum', type: 'select', options: opts(PAYMENT_STATUS_LABEL) }, { name: 'bankName', label: 'Banka' }, { name: 'note', label: 'Not', type: 'textarea' },
    ]} onSubmit={async (v) => { const id = await save.mutateAsync(v); toast.success('Ödeme kaydedildi'); await nav(`payments/${id}`) }} /></Card>
  return <Page title={uuid ? 'Ödemeyi düzenle' : 'Yeni ödeme'}>{!uuid ? form({ employeeUuid: '', type: 'ADVANCE', amount: null, period: today().slice(0, 7), paymentDate: today(), status: 'PENDING', bankName: '', note: '' }) : <QueryView query={query}>{(p) => form({ employeeUuid: p.employeeUuid, type: p.type, amount: p.amount, period: p.period, paymentDate: p.paymentDate, status: p.status, bankName: p.bankName, note: p.note })}</QueryView>}</Page>
}

export function BankFilePage() {
  const companies = useCompanyOptions()
  const all = useQuery(paymentsQuery()).data ?? []
  const [company, setCompany] = useState('')
  const co = company || companies[0]?.value || ''
  const detail = useQuery({ ...companyQuery(co), enabled: !!co }).data
  const [type, setType] = useState<PaymentType>('SALARY')
  const [acc, setAcc] = useState('')
  const [period, setPeriod] = useState('')
  const purpose = type === 'SALARY' || type === 'ADVANCE' ? type : 'OTHER'
  const accounts = (detail?.accounts ?? []).filter((a) => a.purposes.includes(purpose)).sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
  const account = accounts.find((a) => a.uuid === acc) ?? accounts[0]
  const candidates = all.filter((p) => p.companyUuid === co && p.type === type && p.status === 'PENDING')
  const periods = periodsOf(candidates)
  const per = periods.some((p) => p.value === period) ? period : (periods[0]?.value ?? '')
  const list = candidates.filter((p) => p.period === per)
  const ok = list.filter((p) => p.iban)
  const label = (t: string, c: React.ReactNode) => <label className="flex min-w-44 flex-1 flex-col gap-1 text-[13px] font-medium text-ink-2">{t}{c}</label>
  return (
    <Page title="Banka Talimatı" desc="Bekleyen ödemelerden, seçilen hesabın banka şablonuna uygun CSV hazırlanır. Dosya bankaya gönderilmez; indirip internet bankacılığına siz yüklersiniz."
      actions={<Button disabled={!account || !ok.length} onClick={() => {
        const f = bankFile(account!, ok, per)
        download(`${normalizeText(detail!.name).replaceAll(' ', '-')}-${per}-${type.toLowerCase()}-${account!.bank.toLowerCase()}.csv`, f, 'text/csv;charset=utf-8')
        toast.success(`${ok.length} ödemelik talimat dosyası indirildi`)
      }}><IconDownload />Talimat dosyasını indir</Button>}>
      <Card><div className="flex flex-wrap gap-3">
        {label('Şirket', <Select value={co} onChange={(e) => { setCompany(e.target.value); setAcc('') }} options={companies} />)}
        {label('Ödeme türü', <Select value={type} onChange={(e) => setType(e.target.value as PaymentType)} options={opts(PAYMENT_TYPE)} />)}
        {label('Hesap', <Select value={account?.uuid ?? ''} disabled={!accounts.length} onChange={(e) => setAcc(e.target.value)} options={accounts.length ? accounts.map((a) => ({ value: a.uuid, label: `${BANK[a.bank]} · ${a.accountName}` })) : [{ value: '', label: 'Uygun hesap yok' }]} />)}
        {label('Dönem', <Select value={per} disabled={!periods.length} onChange={(e) => setPeriod(e.target.value)} options={periods.length ? periods : [{ value: '', label: 'Bekleyen ödeme yok' }]} />)}
      </div></Card>
      {detail && !accounts.length && <Notice tone="warn">Bu şirkette seçilen ödeme türü için tanımlı banka hesabı yok. İnsan Kaynakları Yöneticisi, şirket profilinden ekleyebilir.</Notice>}
      {ok.length < list.length && <Notice tone="warn">IBAN’ı eksik {list.length - ok.length} ödeme dosyaya eklenmeyecek: {list.filter((p) => !p.iban).map((p) => p.employeeName).join(', ')}</Notice>}
      <Stats><Stat label="Dosyadaki ödeme" value={ok.length} /><Stat label="Toplam tutar" value={fmtMoney(sum(ok))} /></Stats>
      <DataTable rows={list} rowKey={(p) => p.uuid} empty="Bekleyen ödeme yok" cols={[
        { key: 'n', header: 'Alıcı', cell: (p) => p.employeeName }, { key: 'i', header: 'IBAN', cell: (p) => p.iban ? <span className="whitespace-nowrap tabular-nums">{formatIban(p.iban)}</span> : <Badge tone="warn">Eksik</Badge> },
        { key: 'd', header: 'Ödeme tarihi', cell: (p) => fmtDate(p.paymentDate) }, { key: 'a', header: 'Tutar', align: 'right', cell: (p) => fmtMoney(p.amount) },
      ]} />
    </Page>
  )
}
