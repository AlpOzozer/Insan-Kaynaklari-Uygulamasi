import { createFileRoute } from '@tanstack/react-router'
import { AttendanceCodesPage } from '@/features/definitions/AttendanceCodesPage'

export const Route = createFileRoute('/_authenticated/hr/attendance-codes')({ component: AttendanceCodesPage })
