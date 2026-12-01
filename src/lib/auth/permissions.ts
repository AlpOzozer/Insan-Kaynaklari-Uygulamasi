import type { CompanyRole, RoleKey } from '@/server/types'

export const ROLE_LABELS: Record<RoleKey, string> = {
  SYSTEM_OWNER: 'Sistem Sahibi',
  HR_MANAGER: 'İnsan Kaynakları Yöneticisi',
  HR: 'İnsan Kaynakları',
  ACCOUNTING: 'Muhasebe',
  ADVISOR: 'Mali Müşavir',
}

const crud = (m: string) => [`${m}:list`, `${m}:view`, `${m}:create`, `${m}:update`, `${m}:delete`]
const read = (m: string) => [`${m}:list`, `${m}:view`]

const HR = [
  ...crud('employees'),
  'employee-documents:list', 'employee-documents:create', 'employee-documents:delete',
  'compensations:list', 'compensations:create', 'compensations:update',
  ...crud('attendance-codes'),
  ...read('timesheets'), 'timesheets:create', 'timesheets:update', 'timesheets:import', 'timesheets:send', 'timesheets:delete', 'timesheets:advisor-process',
  ...crud('leaves'), 'leaves:manage-types',
  ...crud('credit-leaves'),
  ...crud('job-descriptions'),
  'payroll:list', 'payroll:update', 'payroll:generate',
  ...read('company-profiles'),
]

/** §10.1 yetki matrisi. Global rollerde kapsam tüm şirketler, diğerlerinde üyelik şirketleridir. */
export const ROLE_PERMISSIONS: Record<RoleKey, string[]> = {
  SYSTEM_OWNER: ['*'],
  HR_MANAGER: [
    ...HR, 'employees:list-all', 'compensations:delete', ...crud('company-profiles'), 'advisor-accounts:manage', 'payments:list', 'mail-logs:list', 'mail-logs:test',
  ],
  HR,
  ACCOUNTING: [...read('employees'), 'compensations:list', ...read('timesheets'), 'leaves:list', ...read('company-profiles'), ...crud('payments')],
  ADVISOR: [...read('timesheets'), 'timesheets:advisor-process', ...read('company-profiles')],
}

export interface Session {
  userUuid: string
  name: string
  firstName: string
  lastName: string
  email: string
  phone: string
  globalRole?: 'SYSTEM_OWNER' | 'HR_MANAGER'
  memberships: Array<{ companyUuid: string; companyName: string; role: CompanyRole }>
}

const grants = (role: RoleKey, perm: string) => ROLE_PERMISSIONS[role].includes('*') || ROLE_PERMISSIONS[role].includes(perm)

/** companyUuid verilmezse: herhangi bir şirkette yetkisi var mı? */
export function can(s: Session | null | undefined, perm: string, companyUuid?: string | null): boolean {
  if (!s) return false
  if (s.globalRole && grants(s.globalRole, perm)) return true
  return s.memberships.some((m) => (!companyUuid || m.companyUuid === companyUuid) && grants(m.role, perm))
}
export const isGlobal = (s: Session) => s.globalRole !== undefined

export const roleLabel = (s: Session) =>
  s.globalRole ? ROLE_LABELS[s.globalRole] : [...new Set(s.memberships.map((m) => ROLE_LABELS[m.role]))].join(', ')
