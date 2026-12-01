import { createFileRoute } from '@tanstack/react-router'
import { TimesheetsPage } from '@/features/timesheets/TimesheetsPages'

export const Route = createFileRoute('/_authenticated/advisor/timesheets/')({ component: TimesheetsPage })
