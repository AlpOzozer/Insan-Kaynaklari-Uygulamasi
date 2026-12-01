import { createFileRoute } from '@tanstack/react-router'
import { TimesheetCreatePage } from '@/features/timesheets/TimesheetsPages'

export const Route = createFileRoute('/_authenticated/hr/timesheets/create')({ component: TimesheetCreatePage })
