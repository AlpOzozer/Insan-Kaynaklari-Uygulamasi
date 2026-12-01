import { createFileRoute } from '@tanstack/react-router'
import { EmployeeDetailPage } from '@/features/employees/EmployeeDetailPage'

export const Route = createFileRoute('/_authenticated/hr-manager/employees/$uuid/')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <EmployeeDetailPage key={uuid} uuid={uuid} />
}
