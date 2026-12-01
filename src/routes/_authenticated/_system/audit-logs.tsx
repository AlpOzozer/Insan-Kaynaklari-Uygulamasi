import { createFileRoute } from '@tanstack/react-router'
import { AuditLogsPage } from '@/features/system/SystemPages'

export const Route = createFileRoute('/_authenticated/_system/audit-logs')({ component: AuditLogsPage })
