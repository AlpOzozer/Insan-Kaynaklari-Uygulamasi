import { createFileRoute } from '@tanstack/react-router'
import { LoginPage } from '@/features/system/SystemPages'

export const Route = createFileRoute('/login')({ component: LoginPage })
