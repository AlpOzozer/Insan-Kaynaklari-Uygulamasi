import { createFileRoute } from '@tanstack/react-router'
import { redirectHome } from '@/lib/auth/guards'

export const Route = createFileRoute('/')({ beforeLoad: redirectHome })
