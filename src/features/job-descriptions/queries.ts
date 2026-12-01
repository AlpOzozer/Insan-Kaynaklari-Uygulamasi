import { api, q } from '@/lib/app'

export const jobDescriptionsQuery = (p: { companyUuid?: string } = {}) => q(['job-descriptions', p], () => api.jobDescriptions.list(p))
export const jobDescriptionQuery = (uuid: string) => q(['job-descriptions', uuid], () => api.jobDescriptions.get(uuid))
