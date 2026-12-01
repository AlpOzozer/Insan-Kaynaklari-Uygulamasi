import { createFileRoute } from '@tanstack/react-router'
import { PaymentFormPage } from '@/features/payments/PaymentPages'

export const Route = createFileRoute('/_authenticated/accounting/payments/create')({ component: PaymentFormPage })
