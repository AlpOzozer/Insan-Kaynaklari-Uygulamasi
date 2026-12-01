import { can, type Session } from './permissions'

export type PanelKey = 'hr' | 'hr-manager' | 'accounting' | 'advisor'
export const PANEL_LABELS: Record<PanelKey, string> = {
  hr: 'İnsan Kaynakları',
  'hr-manager': 'İnsan Kaynakları Yöneticisi',
  accounting: 'Muhasebe',
  advisor: 'Mali Müşavir',
}

/** §3.1 — giriş sonrası tek panele yönlendirme */
export function resolvePanel(s: Session): PanelKey | null {
  if (s.globalRole === 'SYSTEM_OWNER') return 'hr-manager'
  if (can(s, 'employees:list-all')) return 'hr-manager'
  if (can(s, 'employees:create')) return 'hr'
  if (can(s, 'payments:create')) return 'accounting'
  if (can(s, 'timesheets:advisor-process')) return 'advisor'
  return null
}
/** Sistem Sahibi dışındakiler yalnızca kendi paneline girebilir */
export const canEnterPanel = (s: Session, p: PanelKey) => s.globalRole === 'SYSTEM_OWNER' || resolvePanel(s) === p
