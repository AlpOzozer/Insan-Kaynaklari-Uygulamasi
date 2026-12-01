import { createFileRoute } from '@tanstack/react-router'
import { JobDescriptionFormPage } from '@/features/job-descriptions/JobDescriptionPages'

export const Route = createFileRoute('/_authenticated/hr/job-descriptions/$uuid/edit')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <JobDescriptionFormPage key={uuid} uuid={uuid} />
}
