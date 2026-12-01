import { createFileRoute } from '@tanstack/react-router'
import { UsersPage } from '@/features/system/SystemPages'

export const Route = createFileRoute('/_authenticated/_system/users')({ component: UsersPage })
