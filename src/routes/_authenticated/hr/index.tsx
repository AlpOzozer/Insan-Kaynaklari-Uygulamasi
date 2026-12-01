import { createFileRoute } from '@tanstack/react-router'
import { HrDashboardPage } from '@/features/dashboards/Dashboards'

export const Route = createFileRoute('/_authenticated/hr/')({ component: HrDashboardPage })
