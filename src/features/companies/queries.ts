import { useQuery } from '@tanstack/react-query'
import { api, q } from '@/lib/app'

export const companiesQuery = q(['companies'], () => api.companyProfiles.list())
export const companyQuery = (uuid: string) => q(['companies', uuid], () => api.companyProfiles.get(uuid))
export const advisorAccountsQuery = (uuid: string) => q(['companies', uuid, 'advisors'], () => api.companyProfiles.advisorAccounts(uuid))
export const useCompanyOptions = () => (useQuery(companiesQuery).data ?? []).map((c) => ({ value: c.uuid, label: c.name }))
