import { toast } from 'sonner'
import { api, q } from '@/lib/app'
import { fmtPeriod } from '@/lib/utils'

export const leavesQuery = (p: { companyUuid?: string; employeeUuid?: string } = {}) => q(['leaves', p], () => api.leaves.list(p))
export const balancesQuery = (p: { companyUuid?: string; year: number; employeeUuid?: string }) => q(['leaves', 'balances', p], () => api.leaves.balances(p))
export const leaveStatsQuery = (p: { companyUuid?: string } = {}) => q(['leaves', 'statistics', p], () => api.leaves.statistics(p))
export const leaveTypesQuery = (p: { companyUuid?: string } = {}) => q(['leaves', 'types', p], () => api.leaves.types(p))
export const creditLeavesQuery = (p: { companyUuid?: string } = {}) => q(['credit-leaves', p], () => api.creditLeaves.list(p))
export const creditBalancesQuery = (p: { companyUuid?: string } = {}) => q(['credit-leaves', 'balances', p], () => api.creditLeaves.balances(p))
export const creditStatsQuery = (p: { companyUuid?: string } = {}) => q(['credit-leaves', 'statistics', p], () => api.creditLeaves.statistics(p))

/** §6.4 — kilitli dönemlere izin yansımadığında kullanıcı uyarılır */
export function notifyLocked(r: { lockedPeriods: Array<{ year: number; month: number }> }, done: string) {
  if (!r.lockedPeriods.length) return void toast.success(`${done}; taslak puantaja yansıtıldı`)
  toast.warning(`${done}, ancak ${r.lockedPeriods.map((p) => fmtPeriod(p.year, p.month)).join(', ')} puantajı kilitli olduğu için güncellenmedi.`, { description: 'Yansıtmak için puantajı düzenlemeye açıp hücreleri düzeltin.', duration: 10000 })
}
