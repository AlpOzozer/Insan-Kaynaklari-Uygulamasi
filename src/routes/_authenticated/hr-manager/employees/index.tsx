import { createFileRoute } from '@tanstack/react-router'
import { EmployeesPage } from '@/features/employees/EmployeesPage'

export const Route = createFileRoute('/_authenticated/hr-manager/employees/')({ component: EmployeesPage })
