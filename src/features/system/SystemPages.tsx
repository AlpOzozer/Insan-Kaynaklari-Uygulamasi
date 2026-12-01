import { IconCalculator, IconPlus, IconTrash } from '@tabler/icons-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type LinkProps, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ThemeButton } from '@/components/layout/AppShell'
import { DataTable } from '@/components/ui/data-table'
import { Badge, Button, Card, Confirm, Dialog, Facts, Input, Notice, Page, QueryView } from '@/components/ui/primitives'
import { FormDialog, SchemaForm } from '@/components/ui/schema-form'
import { useCompanyOptions } from '@/features/companies/queries'
import { api, q, sessionQuery, useSession } from '@/lib/app'
import { resolvePanel } from '@/lib/auth/panels'
import { ROLE_LABELS, ROLE_PERMISSIONS, roleLabel } from '@/lib/auth/permissions'
import { COUNTRY_CODES, DEFAULT_CODE, phoneDigits, phoneError, splitPhone } from '@/lib/phone'
import { fmtDateTime, isPersonName, lettersOnly } from '@/lib/utils'
import { resetDb } from '@/server/db'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/server/seed'
import type { MailLog, RoleKey } from '@/server/types'

export function LoginPage() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const login = useMutation({
    mutationFn: (a: { email: string; password: string }) => api.auth.login(a.email, a.password),
    onSuccess: async (s) => {
      qc.clear()
      qc.setQueryData(sessionQuery.queryKey, s)
      const panel = resolvePanel(s)
      if (!panel) return void toast.error('Hesabınıza atanmış bir panel yok. Yöneticinize başvurun.')
      await nav({ to: `/${panel}` as LinkProps['to'] })
    },
  })
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col justify-center px-6 py-10 sm:px-14">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center justify-between"><span className="grid size-10 place-items-center rounded-lg bg-primary text-primary-ink"><IconCalculator /></span><ThemeButton /></div>
          <h1 className="text-2xl font-semibold tracking-tight">İnsan Kaynakları ve Puantaj</h1>
          <p className="mt-1 mb-6 text-ink-2">Hesabınızla giriş yapın.</p>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); login.mutate({ email, password }) }}>
            <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">E-posta<Input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Şifre<Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            <Button type="submit" disabled={login.isPending} className="mt-1">Giriş yap</Button>
          </form>
        </div>
      </div>
      <div className="flex flex-col justify-center border-t bg-surface px-6 py-10 sm:px-14 lg:border-t-0 lg:border-l">
        <div className="mx-auto w-full max-w-md">
          <h2 className="font-semibold">Demo hesapları</h2>
          <p className="mt-0.5 mb-4 text-ink-2">Veriler kurgusaldır ve yalnızca bu tarayıcıda saklanır.</p>
          <ul className="flex flex-col gap-2">{DEMO_ACCOUNTS.map((a) => (
            <li key={a.email}><button type="button" disabled={login.isPending} onClick={() => login.mutate({ email: a.email, password: DEMO_PASSWORD })} className="flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left hover:border-primary hover:bg-primary-soft"><span><span className="block font-medium">{a.label}</span><span className="block text-xs text-ink-3">{a.email}</span></span><span className="text-xs text-ink-2">{a.scope}</span></button></li>
          ))}</ul>
          <Confirm size="sm" variant="ghost" className="mt-4" danger title="Demo verisi sıfırlansın mı?" desc="Bu tarayıcıdaki tüm kayıtlar silinir ve demo verisi yeniden oluşturulur." confirmLabel="Verileri sıfırla" onConfirm={async () => { await resetDb(); location.reload() }}>Demo verisini sıfırla</Confirm>
        </div>
      </div>
    </div>
  )
}

export function ProfilePage() {
  const s = useSession()
  const qc = useQueryClient()
  const save = useMutation({ mutationFn: api.auth.updateProfile, onSuccess: async () => { await qc.invalidateQueries(); toast.success('Profil güncellendi') } })
  type F = { firstName: string; lastName: string; countryCode: string; phoneNumber: string; currentPassword: string; newPassword: string }
  return (
    <Page title="Profil">
      <Card title="Hesap"><Facts items={[['E-posta', s.email], ['Rol', roleLabel(s)], ['Şirketler', s.globalRole ? 'Tüm şirketler' : s.memberships.map((m) => m.companyName).join(', ')]]} /></Card>
      <Card title="Bilgiler ve şifre" className="max-w-2xl"><SchemaForm<F> key={s.userUuid} submitLabel="Profili kaydet" defaultValues={{ firstName: s.firstName, lastName: s.lastName, ...splitPhone(s.phone), currentPassword: '', newPassword: '' }}
        schema={z.object({ firstName: z.string().trim().min(2, 'Ad girin').refine(isPersonName, 'Yalnızca harf girin'), lastName: z.string().trim().min(2, 'Soyad girin').refine(isPersonName, 'Yalnızca harf girin'), countryCode: z.string(), phoneNumber: z.string(), currentPassword: z.string(), newPassword: z.string() }).superRefine((v, c) => {
          const message = phoneError(v.countryCode, v.phoneNumber)
          if (message) c.addIssue({ code: 'custom', path: ['phoneNumber'], message })
        }).refine((v) => !v.newPassword || v.newPassword.length >= 8, { path: ['newPassword'], message: 'En az 8 karakter' }).refine((v) => !v.newPassword || v.currentPassword, { path: ['currentPassword'], message: 'Mevcut şifreyi girin' })}
        fields={(v) => [{ name: 'firstName', label: 'Ad', filter: lettersOnly }, { name: 'lastName', label: 'Soyad', filter: lettersOnly }, { name: 'countryCode', label: 'Ülke kodu', type: 'select', options: COUNTRY_CODES }, { name: 'phoneNumber', label: 'Telefon numarası', filter: (t) => phoneDigits(t, v.countryCode), placeholder: v.countryCode === DEFAULT_CODE ? '5XXXXXXXXX' : undefined, inputMode: 'tel' }, { name: 'currentPassword', label: 'Mevcut şifre', type: 'password' }, { name: 'newPassword', label: 'Yeni şifre', type: 'password' }]} onSubmit={(v) => save.mutateAsync(v)} /></Card>
    </Page>
  )
}

const mailQuery = q(['mail-logs'], () => api.mailLogs.list())
const mailConfigQuery = q(['mail-logs', 'config'], () => api.mailLogs.config())
const MAIL_STATUS = { LOGGED: ['Kaydedildi', 'info'], SENT: ['Gönderildi', 'ok'], FAILED: ['Hata', 'danger'] } as const
export function MailLogsPage() {
  const query = useQuery(mailQuery)
  const cfg = useQuery(mailConfigQuery).data
  const [view, setView] = useState<MailLog | null>(null)
  const [to, setTo] = useState('')
  const test = useMutation({ mutationFn: () => api.mailLogs.test(to), onSuccess: () => { toast.success('Test e-postası kaydedildi (log modu)'); setTo('') } })
  return (
    <Page title="Giden E-postalar">
      <Card title="Gönderim ayarı">
        {cfg && <Facts items={[['Mod', <Badge tone="info">{cfg.mode}</Badge>], ['SMTP sunucusu', cfg.smtpHost || 'Tanımlı değil'], ['Gönderen', cfg.from], ['Yönlendirme adresi', cfg.redirectTo || 'Yok']]} />}
        <Notice className="mt-3">Log modunda e-posta gönderilmez, yalnızca burada kaydedilir.</Notice>
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); test.mutate() }}><Input aria-label="Test adresi" type="email" required className="w-64" placeholder="ad@ornek.test" value={to} onChange={(e) => setTo(e.target.value)} /><Button type="submit" variant="outline" disabled={test.isPending}>Test e-postası kaydet</Button></form>
      </Card>
      <QueryView query={query}>{(rows) => <DataTable rows={rows} rowKey={(m) => m.uuid} search={(m) => `${m.subject} ${m.toAddresses.join(' ')}`} onRow={setView} empty="E-posta kaydı yok" cols={[
        { key: 'd', header: 'Tarih', sort: (m) => m.createdAt, cell: (m) => fmtDateTime(m.createdAt) }, { key: 's', header: 'Konu', cell: (m) => <span className="font-medium">{m.subject}</span> }, { key: 't', header: 'Alıcı', cell: (m) => <>{m.toAddresses.join(', ')}{m.ccAddresses.length > 0 && <span className="block text-xs text-ink-3">CC: {m.ccAddresses.join(', ')}</span>}</> },
        { key: 'b', header: 'Oluşturan', cell: (m) => m.createdByName }, { key: 'x', header: 'Durum', cell: (m) => <Badge tone={MAIL_STATUS[m.status][1]}>{MAIL_STATUS[m.status][0]}</Badge> },
      ]} />}</QueryView>
      {view && <Dialog open onOpenChange={() => setView(null)} title={view.subject} desc={`${view.toAddresses.join(', ')} · ${fmtDateTime(view.createdAt)}`}><pre className="font-sans whitespace-pre-wrap">{view.bodyText}</pre></Dialog>}
    </Page>
  )
}

const usersQuery = q(['users'], () => api.system.users())
type U = Awaited<ReturnType<typeof api.system.users>>[number]
export function UsersPage() {
  const query = useQuery(usersQuery)
  const companies = useCompanyOptions()
  const me = useSession()
  const [edit, setEdit] = useState<U | 'new' | null>(null)
  type F = { name: string; email: string; password: string; role: RoleKey; companyUuids: string[] }
  const save = useMutation({ mutationFn: (v: F) => {
    const g = v.role === 'SYSTEM_OWNER' || v.role === 'HR_MANAGER' ? v.role : null
    return api.system.saveUser(edit === 'new' ? null : (edit as U).uuid, { ...v, globalRole: g, role: g ? 'HR' : (v.role as 'HR' | 'ACCOUNTING' | 'ADVISOR') })
  }, onSuccess: () => toast.success('Kullanıcı kaydedildi') })
  const del = useMutation({ mutationFn: (u: string) => api.system.removeUser(u) })
  const roleOf = (u: U): RoleKey => u.globalRole ?? u.memberships[0]?.role ?? 'HR'
  return (
    <Page title="Kullanıcılar" actions={<Button onClick={() => setEdit('new')}><IconPlus />Yeni kullanıcı</Button>}>
      <QueryView query={query}>{(rows) => <DataTable rows={rows} rowKey={(u) => u.uuid} search={(u) => `${u.name} ${u.email}`} onRow={setEdit} cols={[
        { key: 'n', header: 'Ad', sort: (u) => u.name, cell: (u) => <span className="font-medium">{u.name}</span> }, { key: 'e', header: 'E-posta', cell: (u) => u.email }, { key: 'r', header: 'Rol', cell: (u) => ROLE_LABELS[roleOf(u)] }, { key: 'c', header: 'Şirketler', cell: (u) => u.globalRole ? 'Tümü' : u.memberships.map((m) => m.companyName).join(', ') || '—' },
        { key: 'x', header: '', align: 'right', cell: (u) => u.uuid !== me.userUuid && <Confirm size="icon" variant="ghost" aria-label="Sil" danger title={`${u.name} silinsin mi?`} desc="Kullanıcı artık giriş yapamaz." confirmLabel="Kullanıcıyı sil" onConfirm={() => del.mutateAsync(u.uuid)}><IconTrash /></Confirm> },
      ]} />}</QueryView>
      {edit && <FormDialog<F> open onClose={() => setEdit(null)} title={edit === 'new' ? 'Yeni kullanıcı' : 'Kullanıcıyı düzenle'} submitLabel="Kullanıcıyı kaydet"
        schema={z.object({ name: z.string().trim().min(2, 'Ad girin'), email: z.email('Geçerli bir e-posta girin'), password: z.string().refine((v) => (edit !== 'new' && !v) || v.length >= 8, 'En az 8 karakter'), role: z.string(), companyUuids: z.array(z.string()) }).refine((v) => v.role === 'SYSTEM_OWNER' || v.role === 'HR_MANAGER' || v.companyUuids.length, { path: ['companyUuids'], message: 'En az bir şirket seçin' })}
        defaultValues={edit === 'new' ? { name: '', email: '', password: '', role: 'HR', companyUuids: [] } : { name: edit.name, email: edit.email, password: '', role: roleOf(edit), companyUuids: edit.memberships.map((m) => m.companyUuid) }}
        fields={[{ name: 'name', label: 'Ad soyad' }, { name: 'email', label: 'E-posta', type: 'email' }, { name: 'password', label: 'Şifre', type: 'password', hint: edit === 'new' ? undefined : 'Değişmeyecekse boş bırakın' }, { name: 'role', label: 'Rol', type: 'select', options: (Object.keys(ROLE_LABELS) as RoleKey[]).map((r) => ({ value: r, label: ROLE_LABELS[r] })) }, { name: 'companyUuids', label: 'Şirketler', type: 'multi', options: companies, wide: true, show: (v) => v.role !== 'SYSTEM_OWNER' && v.role !== 'HR_MANAGER' }]}
        onSubmit={(v) => save.mutateAsync(v)} />}
    </Page>
  )
}

export function RolesPage() {
  const roles = Object.keys(ROLE_LABELS) as RoleKey[]
  const perms = [...new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r]))].filter((p) => p !== '*').sort()
  return (
    <Page title="Roller" desc="Yetkiler modül:eylem biçimindedir. Global roller tüm şirketlerde, diğerleri üye olunan şirketlerde geçerlidir.">
      <DataTable rows={perms} rowKey={(p) => p} pageSize={100} search={(p) => p} cols={[{ key: 'p', header: 'Yetki', cell: (p) => <code className="text-xs">{p}</code> }, ...roles.map((r) => ({ key: r, header: ROLE_LABELS[r], align: 'center' as const, cell: (p: string) => ROLE_PERMISSIONS[r].includes('*') || ROLE_PERMISSIONS[r].includes(p) ? <span className="text-ok">✓</span> : <span className="text-ink-3">—</span> }))]} />
    </Page>
  )
}

const auditQuery = q(['audit-logs'], () => api.system.auditLogs())
export function AuditLogsPage() {
  const query = useQuery(auditQuery)
  return (
    <Page title="Denetim Kayıtları" desc="Son 500 değişiklik.">
      <QueryView query={query}>{(rows) => <DataTable rows={rows} rowKey={(r) => r.uuid} search={(r) => `${r.action} ${r.userName}`} empty="Henüz kayıt yok" cols={[{ key: 'd', header: 'Tarih', sort: (r) => r.createdAt, cell: (r) => fmtDateTime(r.createdAt) }, { key: 'a', header: 'İşlem', cell: (r) => r.action }, { key: 'u', header: 'Kullanıcı', cell: (r) => r.userName }, { key: 's', header: 'Kayıt', cell: (r) => <code className="text-xs text-ink-3">{r.summary}</code> }]} />}</QueryView>
    </Page>
  )
}
