import { createFileRoute } from '@tanstack/react-router'
import { TimesheetsPage } from '@/features/timesheets/TimesheetsPages'

export const Route = createFileRoute('/_authenticated/hr-manager/timesheets/')({ component: TimesheetsPage })
