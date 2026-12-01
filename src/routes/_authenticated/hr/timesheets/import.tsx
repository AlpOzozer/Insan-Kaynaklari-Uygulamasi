import { createFileRoute } from '@tanstack/react-router'
import { PdksImportPage } from '@/features/timesheets/PdksImportPage'

export const Route = createFileRoute('/_authenticated/hr/timesheets/import')({ component: PdksImportPage })
