import { createFileRoute } from '@tanstack/react-router'
import { HrManagerDashboard } from '@/features/dashboards/Dashboards'

export const Route = createFileRoute('/_authenticated/hr-manager/')({ component: HrManagerDashboard })
