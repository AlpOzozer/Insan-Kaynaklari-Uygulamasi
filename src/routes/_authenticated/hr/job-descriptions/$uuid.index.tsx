import { createFileRoute } from '@tanstack/react-router'
import { JobDescriptionDetailPage } from '@/features/job-descriptions/JobDescriptionPages'

export const Route = createFileRoute('/_authenticated/hr/job-descriptions/$uuid/')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <JobDescriptionDetailPage key={uuid} uuid={uuid} />
}
