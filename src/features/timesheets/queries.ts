import { api, q } from '@/lib/app'

export const timesheetsQuery = (p: { companyUuid?: string } = {}) => q(['timesheets', p], () => api.timesheets.list(p))
export const timesheetQuery = (uuid: string) => q(['timesheets', uuid], () => api.timesheets.get(uuid))
export const timesheetStatsQuery = (p: { companyUuid?: string; year: number; month: number }) => q(['timesheets', 'statistics', p], () => api.timesheets.statistics(p))
export const payrollQuery = (uuid: string) => q(['payroll', uuid], () => api.payroll.period(uuid))
export const payrollStatsQuery = (p: { year: number; month: number }) => q(['payroll', 'statistics', p], () => api.payroll.statistics(p))
export type TimesheetDetail = Awaited<ReturnType<typeof api.timesheets.get>>
