import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Columns, HBars } from '@/components/ui/charts'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Card, Empty, Page, QueryView, Skeleton, Stat, Stats } from '@/components/ui/primitives'
import { companiesQuery } from '@/features/companies/queries'
import { daysLeftLabel, PROBATION_TONE } from '@/features/employees/BirthdaysProbation'
import { birthdaysQuery, employeeStatsQuery, probationQuery } from '@/features/employees/queries'
import { leaveStatsQuery } from '@/features/leaves/queries'
import { paymentsQuery, paymentStatsQuery } from '@/features/payments/queries'
import { payrollStatsQuery, timesheetStatsQuery, timesheetsQuery } from '@/features/timesheets/queries'
import { PeriodBadge } from '@/features/timesheets/TimesheetEditorPage'
import { PLink, useCompanyScope, usePNav, useSession } from '@/lib/app'
import { PAYMENT_STATUS, PAYMENT_TYPE } from '@/lib/labels'
import { fmtDate, fmtMoney, fmtMoney0, fmtNum, fmtPeriod, MONTHS } from '@/lib/utils'
import { addDays, diffDays, iso, daysInMonth, shiftMonth, today } from '@/server/rules/dates'

/** Puantajı işlenen dönem: bir önceki ay */
const workPeriod = () => {
  const [y, m] = today().split('-').map(Number)
  return shiftMonth(y, m, -1)
}
const short = (m: number) => MONTHS[m - 1].slice(0, 3)
const Rows = ({ children, empty }: { children: ReactNode[]; empty: string }) => children.length ? <ul className="flex flex-col divide-y">{children}</ul> : <Empty title={empty} />
const Item = ({ left, sub, right }: { left: ReactNode; sub?: ReactNode; right: ReactNode }) => <li className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"><div className="min-w-0"><div className="truncate">{left}</div>{sub && <p className="truncate text-xs text-ink-3">{sub}</p>}</div><div className="shrink-0">{right}</div></li>

export function HrDashboardPage() {
  const companyUuid = useCompanyScope()
  const p = { companyUuid }
  const s = useSession()
  const work = workPeriod()
  const emp = useQuery(employeeStatsQuery(p))
  const leave = useQuery(leaveStatsQuery(p)).data
  const ts = useQuery(timesheetStatsQuery({ ...p, ...work })).data
  const births = (useQuery(birthdaysQuery(p)).data ?? []).filter((b) => b.daysLeft <= 14)
  const prob = (useQuery(probationQuery(p)).data ?? []).filter((x) => x.warnings.length || x.status === 'KRİTİK')
  const sent = ts?.companies.filter((c) => c.period && c.period.status !== 'DRAFT').length ?? 0
  return (
    <Page title={`Merhaba, ${s.name.split(' ')[0]}`} desc={`Puantajı hazırlanan dönem: ${fmtPeriod(work.year, work.month)}`}>
      <QueryView query={emp}>{(e) => <>
        <Stats>
          <Stat label="Toplam çalışan" value={e.active} /><Stat label="Bu ay işe giren" value={e.joined} /><Stat label="Bu ay ayrılan" value={e.left} />
          <Stat label="Bugün izinde" value={leave?.onLeaveToday.length ?? '—'} /><Stat label="Gönderilen puantaj" value={ts ? `${sent} / ${ts.companies.length}` : '—'} tone={ts && sent < ts.companies.length ? 'warn' : undefined} />
        </Stats>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={`Puantaj durumu · ${fmtPeriod(work.year, work.month)}`}>{ts ? <Rows empty="Şirket yok">{ts.companies.map((c) => <Item key={c.companyUuid} left={c.period ? <PLink to={`timesheets/${c.period.uuid}`}>{c.name}</PLink> : c.name} sub={c.period ? `${c.period.stats.empty} boş hücre · doluluk %${fmtNum(c.period.stats.fill)}` : `${c.employeeCount} çalışan`} right={c.period ? <PeriodBadge status={c.period.status} /> : <PLink to="timesheets/create">Dönem aç</PLink>} />)}</Rows> : <Skeleton className="h-24" />}</Card>
          <Card title="Bugün izinde olanlar"><Rows empty="Bugün izinde olan yok">{(leave?.onLeaveToday ?? []).map((l) => <Item key={l.uuid} left={<PLink to={`employees/${l.employeeUuid}`}>{l.employeeName}</PLink>} sub={l.companyName} right={<span className="text-ink-2">{l.typeName} · {fmtDate(l.endDate)} bitiş</span>} />)}</Rows></Card>
          <Card title="Yaklaşan: deneme süresi" actions={<PLink to="probation">Tümü</PLink>}><Rows empty="Kritik deneme süresi yok">{prob.slice(0, 6).map((x) => <Item key={x.uuid} left={<PLink to={`employees/${x.uuid}`}>{x.fullName}</PLink>} sub={`${x.companyName} · 6 ay: ${fmtDate(x.sixMonth)}`} right={<Badge tone={x.warnings.length ? 'warn' : PROBATION_TONE[x.status]}>{x.warnings[0] ?? x.status}</Badge>} />)}</Rows></Card>
          <Card title="Yaklaşan: doğum günleri" actions={<PLink to="birthdays">Tümü</PLink>}><Rows empty="14 gün içinde doğum günü yok">{births.slice(0, 6).map((b) => <Item key={b.uuid} left={<PLink to={`employees/${b.uuid}`}>{b.fullName}</PLink>} sub={`${b.companyName} · ${b.turningAge} yaşına giriyor`} right={<Badge tone="info">{daysLeftLabel(b.daysLeft)}</Badge>} />)}</Rows></Card>
          <Card title="Şirketlere göre çalışan"><HBars label="Çalışan" data={e.byCompany.map((c) => ({ name: c.name, value: c.count }))} /></Card>
          <Card title="Son 6 ay giriş ve çıkış"><Columns series={[{ key: 'joined', label: 'İşe giren' }, { key: 'left', label: 'Ayrılan' }]} data={e.trend.map((t) => ({ name: short(t.month), joined: t.joined, left: t.left }))} /></Card>
        </div>
      </>}</QueryView>
    </Page>
  )
}

export function HrManagerDashboard() {
  const work = workPeriod()
  const nav = usePNav()
  const emp = useQuery(employeeStatsQuery())
  const ts = useQuery(timesheetStatsQuery(work)).data
  const pay = useQuery(payrollStatsQuery(work)).data
  const waiting = ts?.companies.filter((c) => !c.period || c.period.status === 'DRAFT').length
  return (
    <Page title="Dashboard" desc={`Dönem: ${fmtPeriod(work.year, work.month)} · tüm şirketler`}>
      <QueryView query={emp}>{(e) => <>
        <Stats><Stat label="Aktif çalışan" value={e.active} /><Stat label="Bu ay giren" value={e.joined} /><Stat label="Bu ay ayrılan" value={e.left} /><Stat label="Dönem maaş yükü" value={pay ? fmtMoney0(pay.reduce((s, x) => s + x.payable, 0)) : '—'} hint="Puantajdan hesaplanan ödenecek net" /><Stat label="Puantajı bekleyen şirket" value={waiting ?? '—'} tone={waiting ? 'warn' : undefined} /></Stats>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Şirket bazında çalışan"><HBars label="Çalışan" data={e.byCompany.map((c) => ({ name: c.name, value: c.count }))} /></Card>
          <Card title="Son 6 ay giriş ve çıkış"><Columns series={[{ key: 'joined', label: 'İşe giren' }, { key: 'left', label: 'Ayrılan' }]} data={e.trend.map((t) => ({ name: short(t.month), joined: t.joined, left: t.left }))} /></Card>
        </div>
        {ts && <DataTable rows={ts.companies} rowKey={(c) => c.companyUuid} onRow={(c) => nav(c.period ? `timesheets/${c.period.uuid}` : `companies/${c.companyUuid}`)} cols={[
          { key: 'n', header: 'Şirket', cell: (c) => <span className="font-medium">{c.name}</span> }, { key: 'e', header: 'Çalışan', align: 'right', cell: (c) => c.employeeCount }, { key: 's', header: 'Puantaj', cell: (c) => c.period ? <PeriodBadge status={c.period.status} /> : <Badge tone="warn">Açılmadı</Badge> },
          { key: 'f', header: 'Doluluk', align: 'right', cell: (c) => c.period ? `%${fmtNum(c.period.stats.fill)}` : '—' }, { key: 'b', header: 'Boş hücre', align: 'right', cell: (c) => c.period?.stats.empty ?? '—' }, { key: 'p', header: 'Ödenecek net', align: 'right', cell: (c) => fmtMoney(pay?.find((x) => x.companyUuid === c.companyUuid)?.payable) },
        ]} />}
      </>}</QueryView>
    </Page>
  )
}

export function AccountingDashboard() {
  const query = useQuery(paymentStatsQuery)
  const emp = useQuery(employeeStatsQuery()).data
  const list = useQuery(paymentsQuery()).data ?? []
  const nav = usePNav()
  return (
    <Page title="Dashboard">
      <QueryView query={query}>{(s) => <>
        <Stats>
          <Stat label="Bu ay toplam net ödeme" value={fmtMoney0(s.thisMonth)} /><Stat label="Bekleyen ödeme" value={fmtMoney0(s.pending)} hint={`${s.pendingCount} kayıt`} /><Stat label="Bekleyen avans" value={fmtMoney0(s.pendingAdvance)} />
          <Stat label="Yaklaşan ödeme günü" value={fmtDate(s.nextDate)} hint={s.nextDate ? daysLeftLabel(diffDays(today(), s.nextDate)) : undefined} /><Stat label="Aktif çalışan" value={emp?.active ?? '—'} />
        </Stats>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Şirket bazında aylık maaş yükü"><HBars label="Aylık net maaş" fmt={fmtMoney0} data={(emp?.byCompany ?? []).map((c) => ({ name: c.name, value: c.salary }))} /></Card>
          <Card title="Son 6 ay ödemeler"><Columns series={[{ key: 'amount', label: 'Ödeme' }]} fmt={(n) => `${fmtNum(Math.round(n / 1000))} B₺`} data={s.trend.map((t) => ({ name: short(t.month), amount: t.amount }))} /></Card>
        </div>
        <Card title="Bekleyen ve son ödemeler" pad={false} actions={<PLink to="payments">Tümü</PLink>}><DataTable rows={[...list.filter((p) => p.status === 'PENDING'), ...list.filter((p) => p.status !== 'PENDING')].slice(0, 10)} rowKey={(p) => p.uuid} onRow={(p) => nav(`payments/${p.uuid}`)} empty="Ödeme yok" cols={[
          { key: 'n', header: 'Çalışan', cell: (p) => p.employeeName }, { key: 'c', header: 'Şirket', cell: (p) => p.companyName }, { key: 't', header: 'Tür', cell: (p) => PAYMENT_TYPE[p.type] }, { key: 'd', header: 'Tarih', cell: (p) => fmtDate(p.paymentDate) }, { key: 'a', header: 'Tutar', align: 'right', cell: (p) => fmtMoney(p.amount) }, { key: 's', header: 'Durum', cell: (p) => <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge> },
        ]} /></Card>
      </>}</QueryView>
    </Page>
  )
}

export function AdvisorDashboard() {
  const query = useQuery(timesheetsQuery())
  const companies = useQuery(companiesQuery).data ?? []
  const nav = usePNav()
  const work = workPeriod()
  return (
    <Page title="Dashboard" desc={`Dönem: ${fmtPeriod(work.year, work.month)}`}>
      <QueryView query={query}>{(all) => {
        const open = all.filter((p) => p.status !== 'COMPLETED')
        const cur = all.filter((p) => p.year === work.year && p.month === work.month)
        // Bordro son günü: bekleyen dönemlerde ertesi ayın maaş gününden bir gün önce
        const due = open.flatMap((p) => {
          const c = companies.find((x) => x.uuid === p.companyUuid)
          if (!c) return []
          const n = shiftMonth(p.year, p.month, 1)
          return addDays(iso(n.year, n.month, Math.min(c.salaryDay, daysInMonth(n.year, n.month))), -1)
        }).sort()[0]
        return <>
          <Stats><Stat label="Bekleyen puantaj" value={open.length} tone={open.length ? 'warn' : undefined} /><Stat label="Bordro son günü" value={fmtDate(due)} hint={due ? 'En yakın maaş gününden önceki gün' : undefined} tone={due && due < today() ? 'danger' : undefined} /><Stat label="Bu dönem toplam çalışan" value={cur.reduce((s, p) => s + p.stats.employeeCount, 0)} /><Stat label="Bu dönem fazla mesai" value={`${fmtNum(cur.reduce((s, p) => s + p.stats.overtime, 0))} sa`} /></Stats>
          <Card title="Son gelen puantajlar" pad={false} actions={<PLink to="timesheets">Tümü</PLink>}><DataTable rows={[...all].sort((a, b) => (b.sentAt ?? '').localeCompare(a.sentAt ?? '')).slice(0, 8)} rowKey={(p) => p.uuid} onRow={(p) => nav(`timesheets/${p.uuid}`)} empty="Gönderilmiş puantaj yok" cols={[
            { key: 'p', header: 'Dönem', cell: (p) => <span className="font-medium">{fmtPeriod(p.year, p.month)}</span> }, { key: 'c', header: 'Şirket', cell: (p) => p.companyName }, { key: 's', header: 'Durum', cell: (p) => <PeriodBadge status={p.status} /> }, { key: 'e', header: 'Çalışan', align: 'right', cell: (p) => p.stats.employeeCount }, { key: 'g', header: 'Gönderim', cell: (p) => `${fmtDate(p.sentAt)} · ${p.sentByName}` },
          ]} /></Card>
        </>
      }}</QueryView>
    </Page>
  )
}
