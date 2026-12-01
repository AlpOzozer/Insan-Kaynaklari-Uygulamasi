import * as M from '@radix-ui/react-dropdown-menu'
import { IconBuilding, IconCalculator, IconChevronDown, IconLogout, IconMenu2, IconMoon, IconSun, IconUser, IconX } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, type LinkProps, Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Button, Select } from '@/components/ui/primitives'
import { api, useActiveCompanyStore, useCompanyScope, usePanel, useSession, useTheme } from '@/lib/app'
import { PANEL_LABELS, type PanelKey, resolvePanel } from '@/lib/auth/panels'
import { roleLabel } from '@/lib/auth/permissions'
import { cn } from '@/lib/utils'
import { PANEL_MENUS, SYSTEM_MENU } from './panel-sidebar-data'

export function AppShell() {
  const s = useSession()
  const path = useLocation({ select: (l) => l.pathname })
  const seg = usePanel()
  const panel: PanelKey = seg in PANEL_LABELS ? seg : (resolvePanel(s) ?? 'hr')
  const [open, setOpen] = useState(false)
  // Sayfa değişince mobil menü kapanır
  useEffect(() => setOpen(false), [path])
  const owner = s.globalRole === 'SYSTEM_OWNER'
  const groups = [...PANEL_MENUS[panel], ...(owner ? [SYSTEM_MENU] : [])]
  const all = groups.flatMap((g) => g.items.map((i) => i.to))
  // En uzun eşleşen menü öğesi etkindir
  const active = all.filter((t) => path === t || path.startsWith(`${t}/`)).sort((a, b) => b.length - a.length)[0]

  return (
    <div className="flex min-h-dvh">
      {open && <button type="button" aria-label="Menüyü kapat" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={cn('no-print fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r bg-surface transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0', open ? 'translate-x-0' : '-translate-x-full max-lg:invisible')}>
        <div className="flex h-14 items-center gap-2.5 border-b px-4">
          <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-ink"><IconCalculator className="size-5" /></span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-semibold">Personel ve Puantaj</p>
            <p className="truncate text-xs text-ink-3">{PANEL_LABELS[panel]}</p>
          </div>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Menüyü kapat" onClick={() => setOpen(false)}><IconX /></Button>
        </div>
        <nav className="flex-1 overflow-y-auto p-2" aria-label="Panel menüsü">
          {groups.map((g) => (
            <div key={g.title} className="mb-3">
              <p className="px-2 py-1 text-xs font-medium text-ink-3">{g.title}</p>
              {g.items.map((i) => (
                <Link key={i.to} to={i.to as LinkProps['to']} aria-current={active === i.to ? 'page' : undefined}
                  className={cn('flex items-center gap-2.5 rounded-md px-2 py-1.5', active === i.to ? 'bg-primary-soft font-medium text-primary' : 'text-ink-2 hover:bg-surface-2 hover:text-ink')}>
                  <i.icon className="size-4.5 shrink-0" stroke={1.7} />
                  <span className="truncate">{i.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-surface px-3 sm:px-5">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Menü" onClick={() => setOpen(true)}><IconMenu2 /></Button>
          {panel === 'hr' && <CompanySwitcher />}
          {owner && <PanelSwitcher panel={panel} />}
          <div className="flex-1" />
          <ThemeButton />
          <UserMenu panel={panel} />
        </header>
        <main className="flex-1 p-3 sm:p-5"><Outlet /></main>
      </div>
    </div>
  )
}

function CompanySwitcher() {
  const s = useSession()
  const scope = useCompanyScope()
  const set = useActiveCompanyStore((x) => x.setCompany)
  const list = s.memberships.filter((m) => m.role === 'HR')
  if (list.length === 0) return null
  if (list.length === 1)
    return <span className="flex min-w-0 items-center gap-1.5 font-medium"><IconBuilding className="size-4 shrink-0 text-ink-3" /><span className="truncate">{list[0].companyName}</span></span>
  return (
    <Select aria-label="Şirket" className="w-auto max-w-48 font-medium" value={scope ?? 'all'} onChange={(e) => set(e.target.value)}
      options={[{ value: 'all', label: 'Tüm şirketler' }, ...list.map((m) => ({ value: m.companyUuid, label: m.companyName }))]} />
  )
}
function PanelSwitcher({ panel }: { panel: PanelKey }) {
  const nav = useNavigate()
  return (
    <Select aria-label="Panel" className="w-auto max-w-56" value={panel} onChange={(e) => nav({ to: `/${e.target.value}` as LinkProps['to'] })}
      options={(Object.keys(PANEL_LABELS) as PanelKey[]).map((p) => ({ value: p, label: `${PANEL_LABELS[p]} paneli` }))} />
  )
}
export function ThemeButton() {
  const { dark, toggle } = useTheme()
  return <Button variant="ghost" size="icon" aria-label={dark ? 'Açık tema' : 'Koyu tema'} onClick={toggle}>{dark ? <IconSun /> : <IconMoon />}</Button>
}
function UserMenu({ panel }: { panel: PanelKey }) {
  const s = useSession()
  const qc = useQueryClient()
  const nav = useNavigate()
  const item = 'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 outline-none data-[highlighted]:bg-surface-2'
  return (
    <M.Root>
      <M.Trigger asChild>
        <button type="button" className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-surface-2">
          <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{s.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}</span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block font-medium">{s.name}</span>
            <span className="block text-xs text-ink-3">{roleLabel(s)}</span>
          </span>
          <IconChevronDown className="size-4 text-ink-3" />
        </button>
      </M.Trigger>
      <M.Portal>
        <M.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-md border bg-surface p-1 shadow-lg">
          <M.Item className={item} onSelect={() => nav({ to: `/${panel}/profile` as LinkProps['to'] })}><IconUser className="size-4" />Profil</M.Item>
          <M.Item className={item} onSelect={async () => {
            await api.auth.logout()
            qc.clear()
            await nav({ to: '/login' })
          }}><IconLogout className="size-4" />Çıkış yap</M.Item>
        </M.Content>
      </M.Portal>
    </M.Root>
  )
}
