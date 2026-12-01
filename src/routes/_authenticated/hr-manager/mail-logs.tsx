import { createFileRoute } from '@tanstack/react-router'
import { MailLogsPage } from '@/features/system/SystemPages'

export const Route = createFileRoute('/_authenticated/hr-manager/mail-logs')({ component: MailLogsPage })
