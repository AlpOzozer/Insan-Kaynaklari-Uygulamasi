import { createFileRoute } from '@tanstack/react-router'
import { AdvisorDashboard } from '@/features/dashboards/Dashboards'

export const Route = createFileRoute('/_authenticated/advisor/')({ component: AdvisorDashboard })
