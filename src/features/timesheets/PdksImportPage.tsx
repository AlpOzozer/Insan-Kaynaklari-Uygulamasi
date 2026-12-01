import { IconChevronDown, IconDownload, IconRefresh } from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { FileDrop } from '@/components/ui/file-drop'
import { Badge, Button, Card, Checkbox, Notice, Page, Select, Stat, Stats } from '@/components/ui/primitives'
import { useCompanyOptions } from '@/features/companies/queries'
import { employeesQuery } from '@/features/employees/queries'
import { api, useCompanyScope, usePNav } from '@/lib/app'
import { parsePdks, readSheets, writeXlsx } from '@/lib/excel'
import { FLAG } from '@/lib/labels'
import { cn, fmtDate, fmtPeriod } from '@/lib/utils'
import { isSunday, monthDays, shiftMonth, today } from '@/server/rules/dates'
import { isHoliday } from '@/server/rules/holidays'
import type { PdksRow } from '@/server/rules/pdks'
import type { PdksFlag } from '@/server/types'

type Preview = Awaited<ReturnType<typeof api.pdksImport.preview>>
type Person = Preview['people'][number] & { approved: boolean; manual: boolean }

export function PdksImportPage({ timesheetUuid }: { timesheetUuid?: string }) {
  const nav = usePNav()
  const scope = useCompanyScope()
  const companies = useCompanyOptions()
  const [company, setCompany] = useState('')
  const [file, setFile] = useState<{ name: string; rows: PdksRow[] } | null>(null)
  const [meta, setMeta] = useState<Preview | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const [flag, setFlag] = useState('')
  const [view, setView] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const preview = useMutation({
    mutationFn: async (a: { file?: File; rows?: PdksRow[]; name?: string; companyUuid?: string }) => {
      const rows = a.rows ?? parsePdks(await readSheets(a.file!))
      const p = await api.pdksImport.preview({ rows, timesheetUuid, companyUuid: a.companyUuid || scope })
      return { p, rows, name: a.name ?? a.file!.name }
    },
    onSuccess: ({ p, rows, name }) => {
      setFile({ name, rows })
      setMeta(p)
      setPeople(p.people.map((x) => ({ ...x, approved: !!x.employeeUuid, manual: false })))
    },
  })
  const suggest = useMutation({ mutationFn: api.pdksImport.suggest })
  const apply = useMutation({
    mutationFn: () => {
      const ok = people.filter((p) => p.approved && p.employeeUuid)
      return api.pdksImport.apply({
        companyUuid: meta!.companyUuid, year: meta!.year, month: meta!.month, fileName: file!.name, rowCount: meta!.rowCount, unmatchedCount: people.length - ok.length,
        people: ok.map((p) => ({ employeeUuid: p.employeeUuid!, cardNo: p.cardNo, linkCard: p.manual || p.matchedBy === 'name', days: p.days.map(({ date, code, flags }) => ({ date, code, flags })) })),
      })
    },
    onSuccess: (uuid) => { toast.success('PDKS raporu puantaja işlendi'); nav(`timesheets/${uuid}`) },
  })
  const patch = (key: string, f: (p: Person) => Person) => setPeople((l) => l.map((p) => (p.key === key ? f(p) : p)))
  const link = async (p: Person, employeeUuid: string) => {
    if (!employeeUuid) return patch(p.key, (x) => ({ ...x, employeeUuid: null, days: [], approved: false, manual: false }))
    const days = await suggest.mutateAsync({ employeeUuid, rows: p.rows, year: meta!.year, month: meta!.month, reportLastDate: meta!.reportLastDate })
    patch(p.key, (x) => ({ ...x, employeeUuid, days, approved: true, manual: true }))
  }
  const setCode = (key: string, date: string, code: string | null) => patch(key, (p) => ({ ...p, days: p.days.map((d) => (d.date === date ? { ...d, code, flags: [] } : d)) }))

  if (!meta)
    return (
      <Page title="PDKS raporu yükle" desc="Perkotek “Kişi Bazında Giriş-Çıkış” raporu. Dönem rapordaki tarihlerden otomatik bulunur; önizleme onaylanana kadar puantaj değişmez.">
        {!timesheetUuid && !scope && companies.length > 1 && <Select aria-label="Şirket" className="w-auto self-start" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Şirketi rapordan bul" options={companies} />}
        <FileDrop busy={preview.isPending} onFile={(f) => preview.mutate({ file: f, companyUuid: company })} title="PDKS raporunu seçin" hint=".xlsx veya .csv — Kart No, Ad Soyad, Tarih, Giriş, Çıkış, Durum sütunları" />
        <SampleReport />
      </Page>
    )

  const color = new Map(meta.codes.map((c) => [c.code, c.color]))
  const unmatched = people.filter((p) => !p.employeeUuid)
  const flagCount = (f: PdksFlag) => people.reduce((s, p) => s + p.days.filter((d) => d.flags.includes(f)).length, 0)
  const flagged = people.reduce((s, p) => s + p.days.filter((d) => d.flags.length).length, 0)
  const ready = people.filter((p) => p.approved && p.employeeUuid)
  const used = new Set(people.map((p) => p.employeeUuid))
  const locked = meta.periodStatus && meta.periodStatus !== 'DRAFT'
  const shown = people.filter((p) => (!flag || p.days.some((d) => (flag === 'any' ? d.flags.length : d.flags.includes(flag as PdksFlag)))) && (!view || (view === 'un' ? !p.employeeUuid : view === 'ok' ? p.approved : !p.approved)))
  return (
    <Page title={`PDKS önizleme · ${meta.companyName} · ${fmtPeriod(meta.year, meta.month)}`} desc={`${file!.name} — ${meta.rowCount} satır${meta.ignoredRows ? `, ${meta.ignoredRows} satır başka aya ait olduğu için atlandı` : ''}`}
      actions={<>
        <Button variant="outline" onClick={() => { setMeta(null); setFile(null); preview.reset() }}><IconRefresh />Başka dosya</Button>
        <Button disabled={!ready.length || apply.isPending || !!locked} onClick={() => apply.mutate()}>{ready.length} kişiyi puantaja uygula</Button>
      </>}>
      {!timesheetUuid && companies.length > 1 && <label className="flex items-center gap-2 text-ink-2">Şirket<Select className="w-auto" value={meta.companyUuid} onChange={(e) => preview.mutate({ rows: file!.rows, name: file!.name, companyUuid: e.target.value })} options={companies} /></label>}
      {locked && <Notice tone="danger">Bu dönemin puantajı mali müşavire gönderilmiş; uygulamak için önce düzenlemeye açın.</Notice>}
      {!meta.periodUuid && <Notice>Bu dönem henüz açılmamış; uygulandığında taslak olarak oluşturulur.</Notice>}
      {meta.missing.length > 0 && <Notice tone="warn">Raporda bulunmayan çalışanlar ({meta.missing.length}): {meta.missing.join(', ')}</Notice>}
      <Stats><Stat label="Eşleşen kişi" value={people.length - unmatched.length} /><Stat label="Eşleşmeyen kişi" value={unmatched.length} tone={unmatched.length ? 'warn' : undefined} /><Stat label="Bayraklı gün" value={flagged} tone={flagged ? 'warn' : undefined} /><Stat label="Onaylanan" value={ready.length} /></Stats>
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Kişi filtresi" className="w-auto" value={view} onChange={(e) => setView(e.target.value)} placeholder="Tüm kişiler" options={[{ value: 'un', label: 'Eşleşmeyenler' }, { value: 'ok', label: 'Onaylananlar' }, { value: 'no', label: 'Onaylanmayanlar' }]} />
        <Select aria-label="Bayrak filtresi" className="w-auto" value={flag} onChange={(e) => setFlag(e.target.value)} placeholder="Tüm bayraklar" options={[{ value: 'any', label: `Herhangi bir bayrak (${flagged})` }, ...(Object.keys(FLAG) as PdksFlag[]).filter(flagCount).map((f) => ({ value: f, label: `${FLAG[f]} (${flagCount(f)})` }))]} />
        <span className="text-ink-2">{shown.length} kişi</span>
        <Button size="sm" variant="ghost" onClick={() => setPeople((l) => l.map((p) => ({ ...p, approved: !!p.employeeUuid })))}>Tümünü onayla</Button>
        <Button size="sm" variant="ghost" onClick={() => setPeople((l) => l.map((p) => ({ ...p, approved: false })))}>Onayları kaldır</Button>
      </div>
      <div className="flex flex-col gap-2">
        {shown.map((p) => {
          const n = p.days.filter((d) => d.flags.length).length
          const expanded = open === p.key
          return (
            <Card key={p.key} pad={false}>
              <div className="flex flex-wrap items-center gap-3 px-3 py-2">
                <Checkbox aria-label={`${p.name} onayla`} disabled={!p.employeeUuid} checked={p.approved} onChange={(e) => patch(p.key, (x) => ({ ...x, approved: e.target.checked }))} />
                <div className="min-w-40 flex-1"><p className="font-medium">{p.name || 'Adsız'}</p><p className="text-xs text-ink-3">Kart {p.cardNo || 'yok'} · {p.rows.length} satır</p></div>
                {p.employeeUuid ? <Badge tone={p.manual ? 'info' : 'ok'}>{p.manual ? 'Elle bağlandı' : p.matchedBy === 'card' ? 'Kart no ile eşleşti' : 'Ad soyad ile eşleşti'}</Badge> : <Badge tone="warn">Eşleşmedi</Badge>}
                {n > 0 && <Badge tone="warn">{n} bayraklı gün</Badge>}
                <Select aria-label={`${p.name} için çalışan`} className="w-full sm:w-60" value={p.employeeUuid ?? ''} onChange={(e) => link(p, e.target.value)} placeholder="Çalışana bağla…"
                  options={meta.candidates.filter((c) => c.uuid === p.employeeUuid || !used.has(c.uuid)).map((c) => ({ value: c.uuid, label: c.name }))} />
                <Button size="icon" variant="ghost" aria-label="Günleri göster" aria-expanded={expanded} disabled={!p.days.length} onClick={() => setOpen(expanded ? null : p.key)}><IconChevronDown className={cn('transition-transform', expanded && 'rotate-180')} /></Button>
              </div>
              {p.days.length > 0 && (
                <div className="flex flex-wrap gap-0.5 border-t px-3 py-2">
                  {p.days.map((d) => <span key={d.date} title={`${fmtDate(d.date)} · ${d.detail}${d.flags.length ? ` · ${d.flags.map((f) => FLAG[f]).join(', ')}` : ''}`} className={cn('flex w-7 flex-col items-center rounded-sm py-0.5 text-[10px]', d.code ? `code-${color.get(d.code) ?? 'gray'}` : 'border', d.flags.length > 0 && 'ring-2 ring-warn ring-inset')}><span className="opacity-70">{Number(d.date.slice(8))}</span><span className="font-semibold">{d.code ?? (d.flags.length ? '!' : '·')}</span></span>)}
                </div>
              )}
              {expanded && (
                <ul className="border-t">
                  {p.days.filter((d) => d.flags.length || d.code).map((d) => (
                    <li key={d.date} className={cn('flex flex-wrap items-center gap-3 border-b px-3 py-1.5 last:border-0', d.flags.length > 0 && 'bg-warn-soft/50')}>
                      <span className="w-20 tabular-nums">{fmtDate(d.date)}</span><span className="min-w-40 flex-1 text-ink-2">{d.detail}</span>
                      <span className="flex flex-wrap gap-1">{d.flags.map((f) => <Badge key={f} tone="warn">{FLAG[f]}</Badge>)}</span>
                      <Select aria-label={`${fmtDate(d.date)} kodu`} className="h-8 w-44" value={d.code ?? ''} onChange={(e) => setCode(p.key, d.date, e.target.value || null)} placeholder="Boş (mevcut korunur)" options={meta.codes.map((c) => ({ value: c.code, label: `${c.code} — ${c.label}` }))} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )
        })}
      </div>
    </Page>
  )
}

/** Denemek için: kayıtlı çalışanlardan Perkotek düzeninde örnek rapor üretir */
function SampleReport() {
  const scope = useCompanyScope()
  const companies = useCompanyOptions()
  const people = useQuery(employeesQuery({ companyUuid: scope ?? companies[0]?.value })).data
  const make = () => {
    const [y, m] = today().split('-').map(Number)
    const k = shiftMonth(y, m, -1)
    const rows: Array<Array<string>> = [['Kart No', 'Ad Soyad', 'Tarih', 'Giriş', 'Çıkış', 'Durum']]
    const list = (people ?? []).filter((e) => e.status === 'ACTIVE')
    for (const [i, e] of list.entries())
      for (const d of monthDays(k.year, k.month)) {
        if (d < e.employmentStartDate) continue
        const n = Number(d.slice(8))
        const r: [string, string, string] = isHoliday(d) ? ['', '', 'Resmi Tatil'] : isSunday(d) ? ['', '', 'Hafta Tatili'] : i % 5 === 1 && n === 12 ? ['09:02', '', ''] : i % 6 === 2 && (n === 17 || n === 18) ? ['', '', 'Devamsız'] : i % 7 === 3 && n === 20 ? ['', '', 'SAĞLIK RAPORU'] : ['09:00', '18:05', '']
        rows.push([e.pdksCardNo, e.fullName, fmtDate(d), ...r])
      }
    for (const d of monthDays(k.year, k.month).slice(0, 5)) rows.push(['9999', 'Kayıtsız Kişi', fmtDate(d), '09:00', '18:00', ''])
    return writeXlsx(`ornek-pdks-${k.year}-${k.month}.xlsx`, 'Giriş-Çıkış', rows)
  }
  return <Button variant="outline" className="self-start" disabled={!people?.length} onClick={make}><IconDownload />Demo rapor indir</Button>
}
