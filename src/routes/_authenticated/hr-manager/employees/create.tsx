import { createFileRoute } from '@tanstack/react-router'
import { EmployeeFormPage } from '@/features/employees/EmployeeFormPage'

export const Route = createFileRoute('/_authenticated/hr-manager/employees/create')({ component: EmployeeFormPage })
