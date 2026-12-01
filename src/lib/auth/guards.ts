import type { QueryClient } from '@tanstack/react-query'
import { type LinkProps, redirect } from '@tanstack/react-router'
import { sessionQuery } from '@/lib/app'
import { canEnterPanel, type PanelKey, resolvePanel } from './panels'

export interface RouterContext { queryClient: QueryClient }
type Arg = { context: RouterContext }

export async function requireSession({ context }: Arg) {
  const s = await context.queryClient.ensureQueryData(sessionQuery)
  if (!s) throw redirect({ to: '/login' })
  return s
}
export const requirePanel = (panel: PanelKey) => async (a: Arg) => {
  const s = await requireSession(a)
  if (canEnterPanel(s, panel)) return
  const own = resolvePanel(s)
  throw redirect({ to: (own ? `/${own}` : '/login') as LinkProps['to'] })
}
export const requireOwner = async (a: Arg) => {
  const s = await requireSession(a)
  if (s.globalRole !== 'SYSTEM_OWNER') throw redirect({ to: '/' })
}
export const redirectHome = async (a: Arg) => {
  const own = resolvePanel(await requireSession(a))
  throw redirect({ to: (own ? `/${own}` : '/login') as LinkProps['to'] })
}
