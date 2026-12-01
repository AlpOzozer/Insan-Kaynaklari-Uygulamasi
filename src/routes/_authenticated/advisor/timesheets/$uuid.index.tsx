import { createFileRoute } from '@tanstack/react-router'
import { AdvisorTimesheetPage } from '@/features/advisor/AdvisorPages'

export const Route = createFileRoute('/_authenticated/advisor/timesheets/$uuid/')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <AdvisorTimesheetPage key={uuid} uuid={uuid} />
}
