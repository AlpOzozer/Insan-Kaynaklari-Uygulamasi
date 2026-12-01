import { IconCash, IconFileSpreadsheet, IconPrinter, IconTable } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Checkbox, Confirm, Notice, Page, QueryView, Stat, Stats } from '@/components/ui/primitives'
import { NumberInput } from '@/components/ui/schema-form'
import { api, usePNav } from '@/lib/app'
import { writeXlsx } from '@/lib/excel'
import { PAYMENT_STATUS } from '@/lib/labels'
import { fmtDate, fmtMoney, fmtNum, fmtPeriod } from '@/lib/utils'
import type { PayrollRow } from '@/server/modules/payroll'
import { payrollQuery } from './queries'
import { PeriodBadge } from './TimesheetEditorPage'

const total = (rows: PayrollRow[], k: 'netSalary' | 'deductionAmount' | 'holidayExtra' | 'besAmount' | 'enforcement' | 'advance' | 'payable' | 'net') => rows.reduce((s, r) => s + Math.round(r[k] * 100), 0) / 100

export function PayrollPage({ uuid }: { uuid: string }) {
  const query = useQuery(payrollQuery(uuid))
  const nav = usePNav()
  const update = useMutation({ mutationFn: (a: { e: string; patch: Parameters<typeof api.payroll.updateEntry>[2] }) => api.payroll.updateEntry(uuid, a.e, a.patch) })
  const gen = useMutation({
    mutationFn: () => api.payroll.generatePayments(uuid),
    onSuccess: (r) => {
      toast.success(`${r.created} ödeme oluşturuldu, ${r.updated} güncellendi, ${r.skipped} atlandı. Toplam ${fmtMoney(r.total)}`, { duration: 8000 })
      if (r.missingIban.length) toast.warning(`IBAN’ı eksik: ${r.missingIban.join(', ')}`, { duration: 12000 })
      if (r.missingSalary.length) toast.warning(`Net maaşı tanımsız: ${r.missingSalary.join(', ')}`, { duration: 12000 })
    },
  })
  return <QueryView query={query}>{(d) => {
    const money = (r: PayrollRow, k: 'advance' | 'besAmount' | 'netSalary', label: string) => d.canUpdate ? <MoneyCell key={`${r.employeeUuid}${k}${r[k]}`} label={`${r.fullName} ${label}`} value={r[k]} onSave={(v) => update.mutate({ e: r.employeeUuid, patch: { [k]: v } })} /> : fmtMoney(r[k])
    const noSalary = d.rows.filter((r) => !r.netSalary)
    return (
      <Page title={<span className="flex flex-wrap items-center gap-2">Maaş Hesabı · {d.companyName} · {fmtPeriod(d.year, d.month)}<PeriodBadge status={d.status} /></span>} desc={`Tüm tutarlar nettir. Ödeme tarihi ${fmtDate(d.paymentDate)}.`}
        actions={<>
          <Button variant="outline" onClick={() => nav(`timesheets/${uuid}`)}><IconTable />Puantaj</Button>
          <Button variant="outline" onClick={() => window.print()}><IconPrinter />Yazdır / PDF</Button>
          <Button variant="outline" onClick={() => writeXlsx(`maas-hesabi-${d.year}-${String(d.month).padStart(2, '0')}.xlsx`, `${d.companyName} ${d.month}-${d.year}`, [
            ['Çalışan', 'Görev', 'Net maaş', 'Kodlanan gün', 'Kesinti günü', 'Kesinti', 'Resmi tatil ek', 'BES', 'Net', 'İcra', 'Avans', 'Ödenecek net', 'IBAN', 'Not'],
            ...d.rows.map((r) => [r.fullName, r.position, r.netSalary, r.codedDays, r.deductionDays, r.deductionAmount, r.holidayExtra, r.besAmount, r.net, r.enforcement, r.advance, r.payable, r.iban, r.note]),
            ['Toplam', '', total(d.rows, 'netSalary'), null, null, total(d.rows, 'deductionAmount'), total(d.rows, 'holidayExtra'), total(d.rows, 'besAmount'), total(d.rows, 'net'), total(d.rows, 'enforcement'), total(d.rows, 'advance'), total(d.rows, 'payable'), '', ''],
          ], { moneyCols: [2, 5, 6, 7, 8, 9, 10, 11], boldLast: true })}><IconFileSpreadsheet />Excel</Button>
          {d.canGenerate && <Confirm title="Maaş ödemeleri üretilsin mi?" desc={`${d.status === 'DRAFT' ? 'Puantaj hâlâ taslak; sonradan değişirse yeniden üretmeniz gerekir. ' : ''}Bekleyen kayıtlar güncellenir, ödenmiş veya iptal edilmişlere dokunulmaz. Bu işlem para göndermez.`} confirmLabel="Ödemeleri üret" onConfirm={() => gen.mutateAsync()}><IconCash />Ödemeleri üret</Confirm>}
        </>}>
        {noSalary.length > 0 && <Notice tone="warn">Aylık net maaşı tanımlı olmayan çalışanlar: {noSalary.map((r) => r.fullName).join(', ')}</Notice>}
        <Stats><Stat label="Net maaş toplamı" value={fmtMoney(total(d.rows, 'netSalary'))} /><Stat label="Kesinti" value={fmtMoney(total(d.rows, 'deductionAmount'))} /><Stat label="Resmi tatil ek" value={fmtMoney(total(d.rows, 'holidayExtra'))} /><Stat label="Ödenecek net" value={fmtMoney(total(d.rows, 'payable'))} hint={`${d.rows.length} çalışan`} /></Stats>
        <DataTable rows={d.rows} rowKey={(r) => r.employeeUuid} pageSize={200} search={(r) => `${r.fullName} ${r.position}`} cols={[
          { key: 'n', header: 'Çalışan', sort: (r) => r.fullName, cell: (r) => <><span className="font-medium whitespace-nowrap">{r.fullName}</span><span className="block text-xs text-ink-3">{r.position}{!r.iban && <Badge tone="warn" className="ml-1">IBAN eksik</Badge>}</span></> },
          { key: 'm', header: 'Net maaş', align: 'right', cell: (r) => money(r, 'netSalary', 'net maaş') }, { key: 'k', header: 'Kesinti', align: 'right', sort: (r) => r.deductionAmount, cell: (r) => <>{fmtMoney(r.deductionAmount)}<span className="block text-xs text-ink-3">{fmtNum(r.deductionDays)} gün</span></> },
          { key: 'h', header: 'Tatil ek', align: 'right', cell: (r) => <>{fmtMoney(r.holidayExtra)}{r.holidayDays > 0 && <span className="block text-xs text-ink-3">{r.holidayDays} gün</span>}</> },
          { key: 'b', header: 'BES', align: 'right', cell: (r) => <>{money(r, 'besAmount', 'BES')}{d.canUpdate && r.employeeHasBes && r.besAmount !== r.suggestedBes && <button type="button" className="no-print text-xs text-primary underline" onClick={() => update.mutate({ e: r.employeeUuid, patch: { besAmount: r.suggestedBes } })}>Öneri {fmtMoney(r.suggestedBes)}</button>}</> },
          { key: 'i', header: 'İcra', align: 'right', cell: (r) => <label className="inline-flex items-center gap-2"><Checkbox aria-label={`${r.fullName} icra kesintisi`} disabled={!d.canUpdate} checked={r.hasEnforcement} onChange={(e) => update.mutate({ e: r.employeeUuid, patch: { hasEnforcement: e.target.checked } })} />{r.hasEnforcement ? fmtMoney(r.enforcement) : '—'}</label> },
          { key: 'a', header: 'Avans', align: 'right', cell: (r) => money(r, 'advance', 'avans') }, { key: 'p', header: 'Ödenecek net', align: 'right', sort: (r) => r.payable, cell: (r) => <span className="font-semibold whitespace-nowrap">{fmtMoney(r.payable)}</span> },
          { key: 'o', header: 'Ödeme', cell: (r) => r.payment ? <><Badge tone={PAYMENT_STATUS[r.payment.status].tone}>{PAYMENT_STATUS[r.payment.status].label}</Badge>{r.payment.amount !== r.payable && <span className="mt-0.5 block text-xs text-warn">Tutar farklı: {fmtMoney(r.payment.amount)}</span>}</> : <span className="text-ink-3">Üretilmedi</span> },
        ]} footer={<tr><td className="px-3 py-2">Toplam</td>{(['netSalary', 'deductionAmount', 'holidayExtra', 'besAmount', 'enforcement', 'advance', 'payable'] as const).map((k) => <td key={k} className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{fmtMoney(total(d.rows, k))}</td>)}<td /></tr>} />
        <p className="text-xs text-ink-3">Kesinti günü = R + Ç + E + Ü + M + ½Y + (30 − kodlanan gün). Net = maaş + tatil ek − kesinti − BES. İcra = net / 4. Ödenecek = net − icra − avans.</p>
      </Page>
    )
  }}</QueryView>
}

function MoneyCell({ value, onSave, label }: { value: number; onSave: (v: number) => void; label: string }) {
  const [v, setV] = useState<number | null>(value)
  return <NumberInput aria-label={label} className="ml-auto h-8 w-24 text-right" value={v} onChange={setV} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={() => {
    const n = v ?? 0
    if (n < 0) return setV(value)
    if (n !== value) onSave(n)
  }} />
}
