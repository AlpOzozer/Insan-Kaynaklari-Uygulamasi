import { createFileRoute } from '@tanstack/react-router'
import { PaymentDetailPage } from '@/features/payments/PaymentPages'

export const Route = createFileRoute('/_authenticated/accounting/payments/$uuid/')({ component: Page })

function Page() {
  const { uuid } = Route.useParams()
  return <PaymentDetailPage key={uuid} uuid={uuid} />
}
