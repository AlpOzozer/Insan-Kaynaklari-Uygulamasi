import { createFileRoute } from '@tanstack/react-router'
import { ProfilePage } from '@/features/system/SystemPages'

export const Route = createFileRoute('/_authenticated/hr-manager/profile')({ component: ProfilePage })
