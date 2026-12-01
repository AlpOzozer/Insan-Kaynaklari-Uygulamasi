import { IconDownload } from '@tabler/icons-react'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { FileDrop } from '@/components/ui/file-drop'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Page, Select } from '@/components/ui/primitives'
import { api, usePNav } from '@/lib/app'
import { parseEmployees, readSheets, writeXlsx } from '@/lib/excel'
import { fmtDate, fmtMoney } from '@/lib/utils'

const STATUS = { new: { label: 'Yeni', tone: 'ok' }, duplicate: { label: 'Mükerrer', tone: 'warn' }, error: { label: 'Hatalı', tone: 'danger' } } as const

export function EmployeeImportPage() {
  const nav = usePNav()
  const [filter, setFilter] = useState('')
  const preview = useMutation({ mutationFn: async (f: File) => api.employees.importPreview(parseEmployees(await readSheets(f))) })
  const apply = useMutation({ mutationFn: () => api.employees.importApply(preview.data!), onSuccess: (n) => { toast.success(`${n} çalışan eklendi`); nav('employees') } })
  const rows = preview.data ?? []
  const count = (s: string) => rows.filter((r) => r.status === s).length
  return (
    <Page title="Excel’den çalışan aktar" desc="Önce önizleme yapılır; siz onaylayana kadar hiçbir kayıt oluşmaz."
      actions={<Button variant="outline" onClick={() => writeXlsx('Personel listesi.xlsx', 'Personel', [['Ad Soyad', 'Şube', 'Görev', 'Bölüm', 'İşe Giriş Tarihi', 'Doğum Tarihi', 'Telefon', 'TCKN', 'IBAN', 'Net Maaş', 'PDKS Kart No'], ['Örnek Kişi', 'Merkez Şube', 'Garson', 'SALON', '01.11.2026', '15.04.1998', '', '', '', 32000, '2001']])}><IconDownload />Şablon indir</Button>}>
      {!preview.data ? (
        <FileDrop busy={preview.isPending} onFile={(f) => preview.mutate(f)} title="Personel listesini seçin" hint="Personel listesi.xlsx, İK Süreç Takip.xlsx (ANA PERSONEL sayfası) veya CSV" />
      ) : (
        <DataTable rows={rows.filter((r) => !filter || r.status === filter)} rowKey={(r) => String(rows.indexOf(r))} search={(r) => `${r.fullName} ${r.companyName}`}
          toolbar={
            <>
              <Select aria-label="Durum" className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Tüm satırlar" options={(['new', 'duplicate', 'error'] as const).map((s) => ({ value: s, label: `${STATUS[s].label} (${count(s)})` }))} />
              <div className="ml-auto flex gap-2">
                <Button variant="outline" onClick={() => preview.reset()}>Başka dosya</Button>
                <Button disabled={!count('new') || apply.isPending} onClick={() => apply.mutate()}>{count('new')} çalışanı ekle</Button>
              </div>
            </>
          }
          cols={[
            { key: 'l', header: 'Satır', align: 'right', cell: (r) => r.line },
            { key: 's', header: 'Durum', cell: (r) => <><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>{r.status !== 'new' && <span className="mt-0.5 block text-xs text-ink-2">{r.message}</span>}</> },
            { key: 'n', header: 'Ad soyad', cell: (r) => r.fullName }, { key: 'c', header: 'Şirket', cell: (r) => r.companyName },
            { key: 'p', header: 'Görev', cell: (r) => <>{r.position}{r.jobTitle && <span className="block text-xs text-ink-3">Görev tanımı: {r.jobTitle}</span>}</> },
            { key: 'd', header: 'İşe giriş', cell: (r) => fmtDate(r.startDate) }, { key: 'm', header: 'Net maaş', align: 'right', cell: (r) => fmtMoney(r.netSalary) }, { key: 'k', header: 'PDKS kart', cell: (r) => r.pdksCardNo },
          ]} />
      )}
    </Page>
  )
}
