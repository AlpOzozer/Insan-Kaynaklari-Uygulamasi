import { IconFileImport, IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Page, QueryView, Select } from '@/components/ui/primitives'
import { useCan, useCompanyScope, usePanel, usePNav } from '@/lib/app'
import { fmtDate, fmtMoney } from '@/lib/utils'
import { employeesQuery } from './queries'

export function EmployeesPage() {
  const scope = useCompanyScope()
  const query = useQuery(employeesQuery({ companyUuid: scope }))
  const can = useCan()
  const nav = usePNav()
  const panel = usePanel()
  const [status, setStatus] = useState('ACTIVE')
  const [company, setCompany] = useState('')
  const [dept, setDept] = useState('')
  const canCreate = can('employees:create') && panel !== 'accounting'
  return (
    <Page title={panel === 'hr-manager' ? 'Tüm Çalışanlar' : 'Çalışanlar'} actions={canCreate && (
      <>
        <Button variant="outline" onClick={() => nav('employees/import')}><IconFileImport />Excel’den aktar</Button>
        <Button onClick={() => nav('employees/create')}><IconPlus />Yeni çalışan</Button>
      </>
    )}>
      <QueryView query={query}>
        {(all) => {
          const companies = [...new Set(all.map((e) => e.companyName))].sort()
          const depts = [...new Set(all.map((e) => e.department).filter(Boolean))].sort()
          const rows = all.filter((e) => (!status || e.status === status) && (!company || e.companyName === company) && (!dept || e.department === dept))
          return (
            <DataTable rows={rows} rowKey={(e) => e.uuid} onRow={(e) => nav(`employees/${e.uuid}`)} empty="Bu filtrelerle çalışan bulunamadı"
              search={(e) => `${e.fullName} ${e.position} ${e.companyName} ${e.phone} ${e.pdksCardNo}`}
              toolbar={
                <>
                  <Select aria-label="Durum" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Tüm durumlar" options={[{ value: 'ACTIVE', label: 'Aktif' }, { value: 'LEFT', label: 'Ayrıldı' }]} />
                  {companies.length > 1 && <Select aria-label="Şirket" className="w-auto" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Tüm şirketler" options={companies.map((c) => ({ value: c, label: c }))} />}
                  <Select aria-label="Bölüm" className="w-auto" value={dept} onChange={(e) => setDept(e.target.value)} placeholder="Tüm bölümler" options={depts.map((c) => ({ value: c, label: c }))} />
                  <span className="ml-auto text-ink-2">{rows.length} çalışan</span>
                </>
              }
              cols={[
                { key: 'name', header: 'Ad soyad', sort: (e) => e.fullName, cell: (e) => <span className="font-medium">{e.fullName}</span> },
                { key: 'company', header: 'Şirket', sort: (e) => e.companyName, cell: (e) => e.companyName },
                { key: 'pos', header: 'Görev', sort: (e) => e.position, cell: (e) => <>{e.position}<span className="block text-xs text-ink-3">{e.department}</span></> },
                { key: 'start', header: 'İşe giriş', sort: (e) => e.employmentStartDate, cell: (e) => <span className="tabular-nums">{fmtDate(e.employmentStartDate)}</span> },
                { key: 'card', header: 'PDKS kart', cell: (e) => e.pdksCardNo || <span className="text-ink-3">Yok</span> },
                { key: 'net', header: 'Net maaş', align: 'right', sort: (e) => e.netSalary ?? 0, cell: (e) => fmtMoney(e.netSalary) },
                { key: 'st', header: 'Durum', cell: (e) => e.status === 'ACTIVE' ? <Badge tone="ok">Aktif</Badge> : <Badge>Ayrıldı · {fmtDate(e.exitDate)}</Badge> },
              ]} />
          )
        }}
      </QueryView>
    </Page>
  )
}
