import { createFileRoute } from '@tanstack/react-router'
import { RolesPage } from '@/features/system/SystemPages'

export const Route = createFileRoute('/_authenticated/_system/global-roles')({ component: RolesPage })
