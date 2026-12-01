import { createFileRoute } from '@tanstack/react-router'
import { PayrollPage } from '@/features/timesheets/PayrollPage'

export const Route = createFileRoute('/_authenticated/hr/timesheets/$uuid/payroll')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <PayrollPage key={uuid} uuid={uuid} />
}
