import { createFileRoute } from '@tanstack/react-router'
import { LeaveBalancesPage } from '@/features/leaves/LeavePages'

export const Route = createFileRoute('/_authenticated/hr/leave-balances')({ component: LeaveBalancesPage })
