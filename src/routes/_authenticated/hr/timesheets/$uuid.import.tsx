import { createFileRoute } from '@tanstack/react-router'
import { PdksImportPage } from '@/features/timesheets/PdksImportPage'

export const Route = createFileRoute('/_authenticated/hr/timesheets/$uuid/import')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <PdksImportPage key={uuid} timesheetUuid={uuid} />
}
