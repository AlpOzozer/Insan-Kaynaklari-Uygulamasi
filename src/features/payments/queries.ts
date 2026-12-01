import { api, q } from '@/lib/app'

export const paymentsQuery = (p: { companyUuid?: string; period?: string } = {}) => q(['payments', p], () => api.payments.list(p))
export const paymentQuery = (uuid: string) => q(['payments', uuid], () => api.payments.get(uuid))
export const paymentStatsQuery = q(['payments', 'statistics'], () => api.payments.statistics())
