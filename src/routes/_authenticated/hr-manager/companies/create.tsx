import { createFileRoute } from '@tanstack/react-router'
import { CompanyFormPage } from '@/features/companies/CompanyPages'

export const Route = createFileRoute('/_authenticated/hr-manager/companies/create')({ component: CompanyFormPage })
