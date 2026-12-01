import { createFileRoute } from '@tanstack/react-router'
import { AccountingDashboard } from '@/features/dashboards/Dashboards'

export const Route = createFileRoute('/_authenticated/accounting/')({ component: AccountingDashboard })
