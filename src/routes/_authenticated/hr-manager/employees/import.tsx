import { createFileRoute } from '@tanstack/react-router'
import { EmployeeImportPage } from '@/features/employees/EmployeeImportPage'

export const Route = createFileRoute('/_authenticated/hr-manager/employees/import')({ component: EmployeeImportPage })
