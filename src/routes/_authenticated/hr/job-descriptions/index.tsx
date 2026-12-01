import { createFileRoute } from '@tanstack/react-router'
import { JobDescriptionsPage } from '@/features/job-descriptions/JobDescriptionPages'

export const Route = createFileRoute('/_authenticated/hr/job-descriptions/')({ component: JobDescriptionsPage })
