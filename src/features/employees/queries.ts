import { useQuery } from '@tanstack/react-query'
import { api, q } from '@/lib/app'

export const employeesQuery = (p: { companyUuid?: string } = {}) => q(['employees', p], () => api.employees.list(p))
export const employeeQuery = (uuid: string) => q(['employees', uuid], () => api.employees.get(uuid))
export const employeeStatsQuery = (p: { companyUuid?: string } = {}) => q(['employees', 'statistics', p], () => api.employees.statistics(p))
export const birthdaysQuery = (p: { companyUuid?: string } = {}) => q(['employees', 'birthdays', p], () => api.employees.birthdays(p))
export const probationQuery = (p: { companyUuid?: string } = {}) => q(['employees', 'probation', p], () => api.employees.probation(p))
export const compensationsQuery = (uuid: string) => q(['compensations', uuid], () => api.compensations.list(uuid))
export const documentsQuery = (uuid: string) => q(['documents', uuid], () => api.employeeDocuments.list(uuid))
export const useEmployeeOptions = (companyUuid?: string, onlyActive = true) =>
  (useQuery(employeesQuery({ companyUuid })).data ?? []).filter((e) => !onlyActive || e.status === 'ACTIVE').map((e) => ({ value: e.uuid, label: `${e.fullName} — ${e.companyName}` }))
