import { createFileRoute } from '@tanstack/react-router'
import { LeaveTypesPage } from '@/features/leaves/LeavePages'

export const Route = createFileRoute('/_authenticated/hr/leave-types')({ component: LeaveTypesPage })
