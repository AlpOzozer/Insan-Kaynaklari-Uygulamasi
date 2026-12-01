import { createFileRoute } from '@tanstack/react-router'
import { CompanyFormPage } from '@/features/companies/CompanyPages'

export const Route = createFileRoute('/_authenticated/hr-manager/companies/$uuid/edit')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <CompanyFormPage key={uuid} uuid={uuid} />
}
