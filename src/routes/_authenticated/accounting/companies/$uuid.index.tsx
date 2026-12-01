import { createFileRoute } from '@tanstack/react-router'
import { CompanyDetailPage } from '@/features/companies/CompanyPages'

export const Route = createFileRoute('/_authenticated/accounting/companies/$uuid/')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <CompanyDetailPage key={uuid} uuid={uuid} />
}
