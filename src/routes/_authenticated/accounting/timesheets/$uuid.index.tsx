import { createFileRoute } from '@tanstack/react-router'
import { TimesheetEditorPage } from '@/features/timesheets/TimesheetEditorPage'

export const Route = createFileRoute('/_authenticated/accounting/timesheets/$uuid/')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <TimesheetEditorPage key={uuid} uuid={uuid} />
}
