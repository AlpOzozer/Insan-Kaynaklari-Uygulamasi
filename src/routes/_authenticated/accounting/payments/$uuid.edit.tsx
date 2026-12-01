import { createFileRoute } from '@tanstack/react-router'
import { PaymentFormPage } from '@/features/payments/PaymentPages'

export const Route = createFileRoute('/_authenticated/accounting/payments/$uuid/edit')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <PaymentFormPage key={uuid} uuid={uuid} />
}
