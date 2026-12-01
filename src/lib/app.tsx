import { type QueryKey, queryOptions } from '@tanstack/react-query'
import { Link, type LinkProps, useLocation, useNavigate } from '@tanstack/react-router'
import type { ComponentProps, ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '@/server'
import type { PanelKey } from './auth/panels'
import { can, type Session } from './auth/permissions'
import { useQuery } from '@tanstack/react-query'

export { api }
export const q = <R,>(queryKey: QueryKey, queryFn: () => Promise<R>) => queryOptions({ queryKey, queryFn })

export const sessionQuery = q(['session'], () => api.auth.session())
export function useSession(): Session {
  const { data } = useQuery(sessionQuery)
  if (!data) return EMPTY
  return data
}
const EMPTY: Session = { userUuid: '', name: '', firstName: '', lastName: '', email: '', phone: '', memberships: [] }
export function useCan() {
  const s = useSession()
  return (perm: string, companyUuid?: string | null) => can(s, perm, companyUuid)
}

/** §7.3 — seçili şirket; yalnızca /hr panelinde geçerlidir. 'all' = tüm yetkili şirketler */
export const useActiveCompanyStore = create<{ company: string; setCompany: (c: string) => void }>()(
  persist((set) => ({ company: 'all', setCompany: (company) => set({ company }) }), { name: 'ik-active-company' }),
)
export function useCompanyScope(): string | undefined {
  const panel = usePanel()
  const company = useActiveCompanyStore((s) => s.company)
  const s = useSession()
  if (panel !== 'hr' || company === 'all') return undefined
  if (!s.globalRole && !s.memberships.some((m) => m.companyUuid === company)) return undefined
  return company
}

export const usePanel = () => useLocation({ select: (l) => l.pathname.split('/')[1] }) as PanelKey

/** Aynı sayfa farklı panellerde kullanıldığı için bağlantılar panel köküne göre kurulur. */
export function PLink({ to, children, ...rest }: { to: string; children: ReactNode } & Omit<ComponentProps<'a'>, 'href' | 'ref'>) {
  const panel = usePanel()
  return (
    <Link to={`/${panel}/${to}` as LinkProps['to']} className={rest.className ?? 'font-medium text-primary hover:underline'} onClick={(e) => e.stopPropagation()} title={rest.title}>
      {children}
    </Link>
  )
}
export function usePNav() {
  const panel = usePanel()
  const nav = useNavigate()
  return (to: string) => nav({ to: `/${panel}/${to}` as LinkProps['to'] })
}

export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  return {
    dark,
    toggle: () => {
      localStorage.setItem('ik-theme', dark ? 'light' : 'dark')
      setDark(!dark)
    },
  }
}
