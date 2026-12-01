import { createFileRoute } from '@tanstack/react-router'
import { CreditLeavesPage } from '@/features/leaves/LeavePages'

export const Route = createFileRoute('/_authenticated/hr/credit-leaves')({ component: CreditLeavesPage })
