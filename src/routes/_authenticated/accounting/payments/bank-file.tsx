import { createFileRoute } from '@tanstack/react-router'
import { BankFilePage } from '@/features/payments/PaymentPages'

export const Route = createFileRoute('/_authenticated/accounting/payments/bank-file')({ component: BankFilePage })
