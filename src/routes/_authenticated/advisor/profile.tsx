import { createFileRoute } from '@tanstack/react-router'
import { ProfilePage } from '@/features/system/SystemPages'

export const Route = createFileRoute('/_authenticated/advisor/profile')({ component: ProfilePage })
