import { createFileRoute } from '@tanstack/react-router'
import { JobDescriptionFormPage } from '@/features/job-descriptions/JobDescriptionPages'

export const Route = createFileRoute('/_authenticated/hr/job-descriptions/create')({ component: JobDescriptionFormPage })
