import { api, q } from '@/lib/app'

export const codesQuery = (p: { companyUuid?: string } = {}) => q(['attendance-codes', p], () => api.attendanceCodes.list(p))
