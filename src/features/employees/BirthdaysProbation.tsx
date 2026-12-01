import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Page, QueryView, Select, Stat, Stats } from '@/components/ui/primitives'
import { PLink, useCompanyScope } from '@/lib/app'
import type { Tone } from '@/lib/labels'
import { fmtDate } from '@/lib/utils'
import { birthdaysQuery, probationQuery } from './queries'

export const daysLeftLabel = (n: number) => (n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün`)

export function BirthdaysPage() {
  const query = useQuery(birthdaysQuery({ companyUuid: useCompanyScope() }))
  return (
    <Page title="Doğum Günleri">
      <QueryView query={query}>
        {(rows) => (
          <>
            <Stats>
              <Stat label="Bugün" value={rows.filter((r) => r.daysLeft === 0).length} />
              <Stat label="7 gün içinde" value={rows.filter((r) => r.daysLeft <= 7).length} />
              <Stat label="30 gün içinde" value={rows.filter((r) => r.daysLeft <= 30).length} />
            </Stats>
            <DataTable rows={rows} rowKey={(r) => r.uuid} search={(r) => `${r.fullName} ${r.companyName}`} empty="Doğum tarihi girilmiş çalışan yok" cols={[
              { key: 'n', header: 'Ad soyad', sort: (r) => r.fullName, cell: (r) => <PLink to={`employees/${r.uuid}`}>{r.fullName}</PLink> },
              { key: 'c', header: 'Şirket', sort: (r) => r.companyName, cell: (r) => r.companyName }, { key: 'p', header: 'Görev', cell: (r) => r.position },
              { key: 'b', header: 'Doğum tarihi', cell: (r) => fmtDate(r.birthDate) },
              { key: 'l', header: 'Kalan', align: 'right', sort: (r) => r.daysLeft, cell: (r) => r.daysLeft <= 7 ? <Badge tone={r.daysLeft === 0 ? 'primary' : 'info'}>{daysLeftLabel(r.daysLeft)}</Badge> : daysLeftLabel(r.daysLeft) },
              { key: 'a', header: 'Yaş', align: 'right', sort: (r) => r.age, cell: (r) => r.age }, { key: 't', header: 'Gireceği yaş', align: 'right', cell: (r) => r.turningAge },
            ]} />
          </>
        )}
      </QueryView>
    </Page>
  )
}

export const PROBATION_TONE: Record<string, Tone> = { TAKİPTE: 'info', KRİTİK: 'danger', '6 AY DOLDU': 'neutral' }
export function ProbationPage() {
  const query = useQuery(probationQuery({ companyUuid: useCompanyScope() }))
  const [f, setF] = useState('open')
  return (
    <Page title="Deneme Süresi" desc="2 ay ve 6 ay dolum tarihleri. 6. aya 15 gün veya daha az kalanlar kritiktir.">
      <QueryView query={query}>
        {(all) => {
          const rows = all.filter((r) => (f === 'open' ? r.status !== '6 AY DOLDU' : !f || r.status === f))
          return (
            <>
              <Stats>
                <Stat label="Takipte" value={all.filter((r) => r.status === 'TAKİPTE').length} />
                <Stat label="Kritik" value={all.filter((r) => r.status === 'KRİTİK').length} tone="danger" />
                <Stat label="Uyarısı olan" value={all.filter((r) => r.warnings.length).length} tone="warn" />
              </Stats>
              <DataTable rows={rows} rowKey={(r) => r.uuid} search={(r) => `${r.fullName} ${r.companyName}`} empty="Takipte çalışan yok"
                toolbar={<Select aria-label="Durum" className="w-auto" value={f} onChange={(e) => setF(e.target.value)} placeholder="Tümü" options={[{ value: 'open', label: 'Süresi devam edenler' }, { value: 'KRİTİK', label: 'Kritik' }, { value: '6 AY DOLDU', label: '6 ay doldu' }]} />}
                cols={[
                  { key: 'n', header: 'Ad soyad', sort: (r) => r.fullName, cell: (r) => <PLink to={`employees/${r.uuid}`}>{r.fullName}</PLink> },
                  { key: 'c', header: 'Şirket', sort: (r) => r.companyName, cell: (r) => r.companyName },
                  { key: 's', header: 'İşe giriş', sort: (r) => r.employmentStartDate, cell: (r) => fmtDate(r.employmentStartDate) },
                  { key: 'd', header: 'Deneme bitişi', cell: (r) => r.probationMonths ? `${fmtDate(r.probationEnd)} (${r.probationMonths} ay)` : 'Yok' },
                  { key: '2', header: '2 ay', cell: (r) => fmtDate(r.twoMonth) }, { key: '6', header: '6 ay', cell: (r) => fmtDate(r.sixMonth) },
                  { key: 'k', header: '6 aya kalan', align: 'right', sort: (r) => r.daysToSix, cell: (r) => r.daysToSix > 0 ? `${r.daysToSix} gün` : '—' },
                  { key: 'st', header: 'Durum', cell: (r) => <span className="flex flex-wrap gap-1"><Badge tone={PROBATION_TONE[r.status]}>{r.status}</Badge>{r.warnings.map((w) => <Badge key={w} tone="warn">{w}</Badge>)}</span> },
                ]} />
            </>
          )
        }}
      </QueryView>
    </Page>
  )
}
