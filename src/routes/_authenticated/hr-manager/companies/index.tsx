import { createFileRoute } from '@tanstack/react-router'
import { CompaniesPage } from '@/features/companies/CompanyPages'

export const Route = createFileRoute('/_authenticated/hr-manager/companies/')({ component: CompaniesPage })
