import { createFileRoute } from '@tanstack/react-router'
import { TimesheetsPage } from '@/features/timesheets/TimesheetsPages'

export const Route = createFileRoute('/_authenticated/accounting/timesheets/')({ component: TimesheetsPage })
