import { createFileRoute } from '@tanstack/react-router'
import { EmployeeFormPage } from '@/features/employees/EmployeeFormPage'

export const Route = createFileRoute('/_authenticated/hr-manager/employees/$uuid/edit')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <EmployeeFormPage key={uuid} uuid={uuid} />
}
