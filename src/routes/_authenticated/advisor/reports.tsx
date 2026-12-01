import { createFileRoute } from '@tanstack/react-router'
import { AdvisorReportsPage } from '@/features/advisor/AdvisorPages'

export const Route = createFileRoute('/_authenticated/advisor/reports')({ component: AdvisorReportsPage })
