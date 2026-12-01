import { createFileRoute } from '@tanstack/react-router'
import { LeaveRecordsListPage } from '@/features/leaves/LeavePages'

export const Route = createFileRoute('/_authenticated/hr/leaves')({ component: LeaveRecordsListPage })
