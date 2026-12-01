import { createFileRoute } from '@tanstack/react-router'
import { PaymentsPage } from '@/features/payments/PaymentPages'

export const Route = createFileRoute('/_authenticated/accounting/payments/')({ component: PaymentsPage })
